import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import type { Story } from "@/lib/story/schema";
import { encodeWav, ENVELOPE_FPS, loudnessEnvelope, trimSilence } from "./audio";
import { assignVoices, type VoiceSetting } from "./voices";

/** Anything that turns text into mono samples. Kokoro in production, a stub in tests. */
export interface SpeechEngine {
  name: string;
  synthesize(text: string, voice: VoiceSetting): Promise<{ samples: Float32Array; sampleRate: number }>;
}

export interface LineAudio {
  scene_id: string;
  line_index: number;
  speaker_id: string;
  text: string;
  voice: string;
  file: string; // relative to the story's voice/ folder
  seconds: number;
  /** Mouth opening per frame at `envelope_fps`. */
  envelope: number[];
  hash: string;
}

export interface VoiceManifest {
  engine: string;
  envelope_fps: number;
  created_at: string;
  lines: LineAudio[];
}

/** Pause inserted after each line when clips are laid end to end. */
export const GAP_AFTER_LINE = 0.25;

export function lineHash(text: string, voice: VoiceSetting, engine: string): string {
  return createHash("sha1").update(`${engine}|${voice.voice}|${voice.speed}|${text}`).digest("hex").slice(0, 12);
}

export async function readManifest(voiceDir: string): Promise<VoiceManifest | null> {
  try {
    return JSON.parse(await fs.readFile(path.join(voiceDir, "manifest.json"), "utf8"));
  } catch {
    return null;
  }
}

export interface SynthesizeResult {
  manifest: VoiceManifest;
  cast: Record<string, VoiceSetting>;
  generated: number;
  reused: number;
}

/**
 * Generates one WAV per subtitle line. A clip whose text, voice and speed
 * did not change since the last run is reused instead of regenerated, so
 * editing one line only re-voices that line.
 */
export async function synthesizeStory(
  story: Story,
  voiceDir: string,
  engine: SpeechEngine,
  onProgress?: (done: number, total: number) => void,
): Promise<SynthesizeResult> {
  await fs.mkdir(voiceDir, { recursive: true });
  const cast = assignVoices(story.characters, story.voice_cast);
  const previous = await readManifest(voiceDir);
  const reusable = new Map((previous?.lines ?? []).map((l) => [l.hash, l]));

  const jobs = story.scenes.flatMap((scene) =>
    scene.lines.map((line, line_index) => ({ scene, line, line_index })),
  );
  const lines: LineAudio[] = [];
  let generated = 0;
  let reused = 0;

  for (const [i, { scene, line, line_index }] of jobs.entries()) {
    const voice = cast[line.speaker_id] ?? cast.narrator;
    const hash = lineHash(line.text, voice, engine.name);
    const file = `${scene.id}-${line_index}-${hash}.wav`;
    const old = reusable.get(hash);

    if (old && (await exists(path.join(voiceDir, old.file)))) {
      lines.push({ ...old, scene_id: scene.id, line_index, speaker_id: line.speaker_id });
      reused++;
    } else {
      const { samples, sampleRate } = await engine.synthesize(line.text, voice);
      const trimmed = trimSilence(samples, sampleRate);
      await fs.writeFile(path.join(voiceDir, file), encodeWav(trimmed, sampleRate));
      lines.push({
        scene_id: scene.id,
        line_index,
        speaker_id: line.speaker_id,
        text: line.text,
        voice: voice.voice,
        file,
        seconds: Math.round((trimmed.length / sampleRate) * 1000) / 1000,
        envelope: loudnessEnvelope(trimmed, sampleRate),
        hash,
      });
      generated++;
    }
    onProgress?.(i + 1, jobs.length);
  }

  // Remove clips no line uses any more.
  const keep = new Set(lines.map((l) => l.file));
  for (const name of await fs.readdir(voiceDir)) {
    if (name.endsWith(".wav") && !keep.has(name)) await fs.rm(path.join(voiceDir, name));
  }

  const manifest: VoiceManifest = {
    engine: engine.name,
    envelope_fps: ENVELOPE_FPS,
    created_at: new Date().toISOString(),
    lines,
  };
  await fs.writeFile(path.join(voiceDir, "manifest.json"), JSON.stringify(manifest));
  return { manifest, cast, generated, reused };
}

/** Real seconds per scene from the manifest (clips plus the gap after each line). */
export function sceneSecondsFromManifest(manifest: VoiceManifest): Map<string, number> {
  const seconds = new Map<string, number>();
  for (const l of manifest.lines) {
    seconds.set(l.scene_id, (seconds.get(l.scene_id) ?? 0) + l.seconds + GAP_AFTER_LINE);
  }
  return seconds;
}

async function exists(file: string): Promise<boolean> {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}
