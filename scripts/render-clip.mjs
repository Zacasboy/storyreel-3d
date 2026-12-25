// Renders one clip of a clip project to a vertical MP4 (1080x1920, 30 fps, H.264 + AAC).
//
// Usage:
//   npm run render:clip -- <project-id>                    the best clip
//   npm run render:clip -- <project-id> --clip <clip-id>   one clip
//   npm run render:clip -- <project-id> --all              every clip
//   options: --level 4        try another creativity level (0 to 5)
//            --scale 0.5      quick 540x960 preview
//            --concurrency 2  --gl angle  --browser <path>   as in render.mjs
//
// Output in data/clips/<id>/renders/: <clip>.mp4, .jpg, .srt, .vtt and .report.json.
// The original video is only read: the part that is needed is copied to work/ first.
import { bundle } from "@remotion/bundler";
import { RenderInternals, renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";

const root = path.resolve(import.meta.dirname, "..");
try {
  process.loadEnvFile(path.join(root, ".env.local"));
} catch {}
const env = (name) => process.env[`SDF_${name}`] ?? process.env[`STORYREEL_${name}`];
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    clip: { type: "string" },
    all: { type: "boolean", default: false },
    level: { type: "string" },
    concurrency: { type: "string" },
    gl: { type: "string", default: env("GL") ?? "angle" },
    scale: { type: "string", default: "1" },
    browser: { type: "string", default: env("BROWSER") },
  },
});
const projectId = positionals[0];
if (!projectId || !/^[a-z0-9-]{8,64}$/.test(projectId)) {
  console.error("Usage: npm run render:clip -- <project-id> [--clip <clip-id> | --all] [--level 0-5]");
  process.exit(1);
}

const dir = path.join(env("DATA_DIR") ?? path.join(root, "data"), "clips", projectId);
const outDir = path.join(dir, "renders");
const workDir = path.join(dir, "work");
await mkdir(outDir, { recursive: true });

const status = { state: "rendering", clip: null, progress: 0, updated_at: "", error: null };
const writeStatus = () => {
  status.updated_at = new Date().toISOString();
  return writeFile(path.join(outDir, "status.json"), JSON.stringify(status)).catch(() => {});
};

try {
  await main();
  status.state = "done";
  status.progress = 1;
  await writeStatus();
  console.log("Done.");
} catch (error) {
  const message = String(error?.message ?? error);
  status.state = "failed";
  status.error = /Chrome Headless Shell|remotion\.media/i.test(message)
    ? "Could not download the render browser. Check your internet connection, or set SDF_BROWSER in .env.local to a Chrome or Chromium path."
    : message;
  await writeStatus();
  console.error(error);
  process.exitCode = 1;
}

async function ff(bin, args) {
  const result = await RenderInternals.callFf({
    bin,
    args,
    indent: false,
    logLevel: "error",
    binariesDirectory: null,
    cancelSignal: undefined,
    options: { reject: false },
  });
  if (result.exitCode !== 0) throw new Error(`${bin} failed: ${result.stderr.trim().split("\n").at(-1)}`);
  return result;
}

async function main() {
  const readJson = async (name) => JSON.parse(await readFile(path.join(dir, name), "utf8"));
  const project = await readJson("project.json");
  const transcript = await readJson("transcript.json");
  const analysis = existsSync(path.join(dir, "analysis.json")) ? await readJson("analysis.json") : { silences: [], shots: [] };
  if (values.level !== undefined) {
    const level = Number(values.level);
    if (!Number.isInteger(level) || level < 0 || level > 5) throw new Error("--level goes from 0 to 5.");
    for (const clip of project.clips) {
      clip.level = level;
      for (const beat of clip.beats) beat.level = null;
    }
  }
  const clips = values.all ? project.clips : project.clips.filter((c) => c.id === (values.clip ?? project.clips[0]?.id));
  if (clips.length === 0) throw new Error("No clip to render. Plan the clips first.");

  await rm(workDir, { recursive: true, force: true });
  await mkdir(workDir, { recursive: true });
  try {
    const media = new Map();
    for (const clip of clips) media.set(clip.id, await cutSource(project, transcript, clip));
    console.log("Bundling the video project…");
    const serveUrl = await bundle({
      entryPoint: path.join(root, "remotion", "index.ts"),
      publicDir: workDir,
      webpackOverride: (config) => ({
        ...config,
        resolve: { ...config.resolve, alias: { ...(config.resolve?.alias ?? {}), "@": path.join(root, "src") } },
      }),
    });
    for (const clip of clips) await renderClip({ serveUrl, project, transcript, analysis, clip, media: media.get(clip.id) });
    await rm(serveUrl, { recursive: true, force: true });
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

/** Copies only the seconds this clip needs, small enough to decode fast. */
async function cutSource(project, transcript, clip) {
  const { source, settings } = project;
  const input = path.join(dir, source.file);
  const start = Math.max(0, transcript.words[clip.start_word].start - 1);
  const seconds = Math.min(source.seconds, transcript.words[clip.end_word].end + 2) - start;
  const cut = ["-v", "error", "-y", "-ss", start.toFixed(3), "-i", input, "-t", seconds.toFixed(3)];
  if (source.has_video) {
    // The picture is cropped to 9:16, so 1920 lines are enough, or more if it is zoomed in.
    const lines = Math.min(source.height, Math.round(1920 * Math.min(2, settings.zoom)));
    await ff("ffmpeg", [
      ...cut, "-an", "-vf", `scale=-2:${lines - (lines % 2)},format=yuv420p`,
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-g", "15", path.join(workDir, `${clip.id}.mp4`),
    ]);
  }
  if (source.has_audio) {
    // Level 0 leaves the sound as it was; the others get even loudness for phones.
    const level = clip.level ?? settings.level;
    const loudness = level === 0 ? [] : ["-af", "loudnorm=I=-14:TP=-1.5:LRA=11"];
    await ff("ffmpeg", [...cut, "-vn", ...loudness, "-ar", "48000", "-c:a", "pcm_s16le", path.join(workDir, `${clip.id}.wav`)]);
  }
  return {
    videoUrl: source.has_video ? `static:${clip.id}.mp4` : null,
    audioUrl: source.has_audio ? `static:${clip.id}.wav` : null,
    mediaStart: start,
  };
}

async function renderClip({ serveUrl, project, transcript, analysis, clip, media }) {
  const { source, settings } = project;
  const chromiumOptions = { gl: values.gl };
  const browserExecutable = values.browser ?? null;
  const firstWord = Math.max(0, clip.start_word - 1);
  const inputProps = {
    clip, settings, source, ...media, firstWord,
    words: transcript.words.slice(firstWord, clip.end_word + 2),
    silences: analysis.silences,
  };
  const composition = await selectComposition({ serveUrl, id: "Clip", inputProps, chromiumOptions, browserExecutable });
  const { summary } = composition.props;
  const seconds = composition.durationInFrames / composition.fps;
  console.log(`${clip.title}: ${composition.durationInFrames} frames (${seconds.toFixed(1)} s)`);

  const output = path.join(outDir, `${clip.id}.mp4`);
  const scale = Number(values.scale);
  const started = Date.now();
  status.clip = clip.id;
  status.progress = 0;
  await writeStatus();
  let shown = 0;
  await renderMedia({
    composition, serveUrl, inputProps, chromiumOptions, browserExecutable, scale,
    codec: "h264",
    audioCodec: "aac",
    crf: 19,
    outputLocation: output,
    concurrency: Number(values.concurrency ?? Math.max(1, Math.floor(os.cpus().length / 2))),
    onProgress: ({ progress }) => {
      status.progress = progress;
      void writeStatus();
      if (progress >= shown + 0.1) {
        shown = progress;
        console.log(`  ${Math.floor(progress * 100)}%`);
      }
    },
  });
  await renderStill({
    composition, serveUrl, inputProps, chromiumOptions, browserExecutable,
    frame: Math.min(30, composition.durationInFrames - 1),
    output: path.join(outDir, `${clip.id}.jpg`),
    imageFormat: "jpeg",
  });

  const stamp = (s, mark) => new Date(Math.round(s * 1000)).toISOString().slice(11, 23).replace(".", mark);
  const lines = (mark) => summary.cues.map((c, i) => `${mark === "," ? `${i + 1}\n` : ""}${stamp(c.start, mark)} --> ${stamp(c.end, mark)}\n${c.text}\n`).join("\n");
  await writeFile(path.join(outDir, `${clip.id}.srt`), lines(","));
  await writeFile(path.join(outDir, `${clip.id}.vtt`), `WEBVTT\n\n${lines(".")}`);

  const report = await check({ output, seconds, scale, project, transcript, clip, summary, minutes: (Date.now() - started) / 60000 });
  await writeFile(path.join(outDir, `${clip.id}.report.json`), JSON.stringify(report, null, 2));
  for (const c of report.checks) console.log(`  ${c.ok ? "ok  " : "FAIL"} ${c.name}: ${c.found}`);
  console.log(`  saved ${path.relative(root, output)} in ${report.render_minutes} min`);
}

/** Measures the finished file. It cannot judge facts or taste: those stay with the creator. */
async function check({ output, seconds, scale, project, transcript, clip, summary, minutes }) {
  const { stdout } = await ff("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", output]);
  const info = JSON.parse(stdout);
  const video = info.streams.find((s) => s.codec_type === "video");
  const audio = info.streams.find((s) => s.codec_type === "audio");
  const found = Number(info.format.duration);
  const size = `${video?.width}x${video?.height}`;
  const expected = `${1080 * scale}x${1920 * scale}`;
  const checks = [
    { name: "Video codec", ok: video?.codec_name === "h264", found: video?.codec_name ?? "none" },
    { name: "Size", ok: size === expected, found: size },
    { name: "Length", ok: Math.abs(found - seconds) < 0.2, found: `${found.toFixed(2)} s, planned ${seconds.toFixed(2)} s` },
    { name: "Sound", ok: !!audio || !project.source.has_audio, found: audio?.codec_name ?? "none" },
    { name: "Subtitles in order", ok: summary.cues.every((c, i, all) => c.end > c.start && (i === 0 || c.start >= all[i - 1].end - 0.05)), found: `${summary.cues.length} lines` },
  ];
  if (audio && project.source.has_audio) {
    const { stdout: wav } = await RenderInternals.callFf({
      bin: "ffmpeg", args: ["-v", "error", "-i", output, "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", "-f", "wav", "-"],
      indent: false, logLevel: "error", binariesDirectory: null, cancelSignal: undefined, options: { encoding: null, maxBuffer: 1e9 },
    });
    let peak = 0;
    let clipped = 0;
    for (let i = 78; i + 1 < wav.length; i += 2) {
      const v = Math.abs(wav.readInt16LE(i));
      if (v > peak) peak = v;
      if (v >= 32760) clipped++;
    }
    checks.push({ name: "Sound is audible", ok: peak > 1000, found: `peak ${(20 * Math.log10(Math.max(1, peak) / 32768)).toFixed(1)} dB` });
    checks.push({ name: "Sound is not distorted", ok: clipped < 50, found: `${clipped} clipped samples` });
  }
  const review = [];
  if (clip.context_warning) review.push(clip.context_warning);
  if (project.settings.rights === "unknown") review.push("Nobody has confirmed the right to reuse this video.");
  if (!transcript.word_timing) review.push("Word times are estimated from subtitle lines, so text can run slightly early or late.");
  if (project.plan_source === "basic") review.push("Planned with basic rules, not by AI: check that the pictures fit the meaning.");
  return {
    clip: clip.id,
    title: clip.title,
    source: { file: project.source.original_name, sha256: project.source.sha256, from: transcript.words[clip.start_word].start, to: transcript.words[clip.end_word].end, pieces: summary.pieces, credit: project.settings.credit, rights: project.settings.rights },
    editorial_score: clip.total,
    selected_because: clip.reason,
    pauses_removed_seconds: summary.trimmed,
    size_mb: Math.round(((await stat(output)).size / 1e6) * 10) / 10,
    render_minutes: Math.round(minutes * 10) / 10,
    checks,
    passed: checks.every((c) => c.ok),
    review,
    created_at: new Date().toISOString(),
  };
}
