import { promises as fs } from "node:fs";
import path from "node:path";
import { RenderInternals } from "@remotion/renderer";
import type { Analysis, Source } from "./schema";

/**
 * FFmpeg work. Uses the FFmpeg that ships inside Remotion, so there is nothing
 * to install. Arguments always go as an array, never through a shell.
 * The original file is only ever read.
 */

export class MediaError extends Error {}

async function ff(bin: "ffmpeg" | "ffprobe", args: string[], binary = false): Promise<{ stdout: Buffer; stderr: string }> {
  const child = RenderInternals.callFf({
    bin,
    args,
    indent: false,
    logLevel: "error",
    binariesDirectory: null,
    cancelSignal: undefined,
    options: { stdio: ["ignore", "pipe", "pipe"], buffer: false, reject: false },
  });
  const out: Buffer[] = [];
  let err = "";
  child.stdout?.on("data", (d: Buffer) => out.push(d));
  child.stderr?.on("data", (d: Buffer) => {
    // Silence reports arrive here; keep the end of anything longer.
    err = (err + d.toString("utf8")).slice(-4_000_000);
  });
  const code = await new Promise<number | null>((resolve, reject) => {
    child.on("error", reject);
    child.on("close", resolve);
  });
  if (code !== 0) throw new MediaError(err.trim().split("\n").at(-1) || `${bin} failed.`);
  return { stdout: Buffer.concat(out), stderr: binary ? "" : err };
}

type ProbeStream = {
  codec_type?: string;
  width?: number;
  height?: number;
  avg_frame_rate?: string;
  tags?: { rotate?: string };
  side_data_list?: { rotation?: number }[];
  disposition?: { attached_pic?: number };
};

export async function probe(file: string): Promise<Omit<Source, "file" | "original_name" | "sha256" | "bytes">> {
  let data: { streams?: ProbeStream[]; format?: { duration?: string } };
  try {
    const { stdout } = await ff("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", file]);
    data = JSON.parse(stdout.toString("utf8"));
  } catch {
    throw new MediaError("This file is not a video or audio file that can be read.");
  }
  const video = data.streams?.find((s) => s.codec_type === "video" && !s.disposition?.attached_pic);
  const audio = data.streams?.find((s) => s.codec_type === "audio");
  const seconds = Number(data.format?.duration ?? 0);
  if ((!video && !audio) || !(seconds > 0)) throw new MediaError("This file has no video or sound to work with.");
  const [n, d] = (video?.avg_frame_rate ?? "0/1").split("/").map(Number);
  // Phones store upright video as sideways frames plus a rotation.
  const rotation = Math.abs(Number(video?.side_data_list?.find((s) => s.rotation !== undefined)?.rotation ?? video?.tags?.rotate ?? 0));
  const sideways = rotation % 180 === 90;
  return {
    seconds,
    width: (sideways ? video?.height : video?.width) ?? 0,
    height: (sideways ? video?.width : video?.height) ?? 0,
    fps: d ? Math.round((n / d) * 100) / 100 : 0,
    has_video: !!video,
    has_audio: !!audio,
  };
}

/** 16 kHz mono samples, the format speech recognition expects. */
export async function speechSamples(file: string): Promise<Float32Array> {
  const { stdout } = await ff("ffmpeg", ["-v", "error", "-i", file, "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", "-f", "wav", "-"], true);
  // Written to a pipe, the header has no final size: find the data chunk and take the rest.
  const at = stdout.indexOf("data", 12, "latin1") + 8;
  const count = Math.floor((stdout.length - at) / 2);
  const samples = new Float32Array(count);
  for (let i = 0; i < count; i++) samples[i] = stdout.readInt16LE(at + i * 2) / 0x8000;
  return samples;
}

export function parseSilences(log: string, seconds: number): Analysis["silences"] {
  const silences: Analysis["silences"] = [];
  let start: number | null = null;
  for (const m of log.matchAll(/silence_(start|end): (-?[\d.]+)/g)) {
    if (m[1] === "start") start = Math.max(0, Number(m[2]));
    else if (start !== null) {
      silences.push({ start, end: Number(m[2]) });
      start = null;
    }
  }
  if (start !== null) silences.push({ start, end: seconds });
  return silences;
}

const SHOT = { width: 32, height: 18, fps: 4 };

/** Finds camera changes by comparing tiny grey frames, four per second. */
export function findShots(frames: Buffer, width: number = SHOT.width, height: number = SHOT.height, fps: number = SHOT.fps): number[] {
  const size = width * height;
  const count = Math.floor(frames.length / size);
  const difference: number[] = [0];
  for (let f = 1; f < count; f++) {
    let sum = 0;
    for (let i = 0; i < size; i++) sum += Math.abs(frames[f * size + i] - frames[(f - 1) * size + i]);
    difference.push(sum / size);
  }
  const shots: number[] = [];
  for (let f = 1; f < count; f++) {
    const near = [...difference.slice(Math.max(1, f - 4), f), ...difference.slice(f + 1, f + 5)];
    const usual = near.length ? near.reduce((a, b) => a + b, 0) / near.length : 0;
    // A cut stands out from the movement around it.
    if (difference[f] > 18 && difference[f] > usual * 3) shots.push(f / fps);
  }
  return shots;
}

export async function analyse(file: string, source: Pick<Source, "seconds" | "has_audio" | "has_video">): Promise<Analysis> {
  const [silences, shots] = await Promise.all([
    source.has_audio
      ? ff("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-vn", "-af", "silencedetect=noise=-35dB:d=0.4", "-f", "null", "-"]).then((r) =>
          parseSilences(r.stderr, source.seconds),
        )
      : [],
    source.has_video
      ? ff(
          "ffmpeg",
          ["-v", "error", "-i", file, "-an", "-vf", `scale=${SHOT.width}:${SHOT.height}:flags=area,format=gray`, "-r", String(SHOT.fps), "-c:v", "rawvideo", "-f", "image2pipe", "-"],
          true,
        ).then((r) => findShots(r.stdout))
      : [],
  ]);
  return { silences, shots };
}

/** Reads cached signals, measuring them the first time. */
export async function cachedAnalysis(dir: string, source: Source): Promise<Analysis> {
  const file = path.join(dir, "analysis.json");
  try {
    return JSON.parse(await fs.readFile(file, "utf8"));
  } catch {
    const analysis = await analyse(path.join(dir, source.file), source);
    await fs.writeFile(file, JSON.stringify(analysis));
    return analysis;
  }
}
