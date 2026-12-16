import { estimateLineSeconds } from "@/lib/story/episodes";
import type { Line, Scene, Story } from "@/lib/story/schema";
import { GAP_AFTER_LINE, type LineAudio, type VoiceManifest } from "@/lib/voice/manifest";

/**
 * Frame-exact plan of one episode: when each scene, line and subtitle chunk
 * starts and ends. Pure data, shared by the renderer and the tests.
 */

export const FPS = 30;
/** Beat at the start of each scene before the first line. */
export const SCENE_LEAD_IN = 0.2;
/** Hold on the last frame before the episode ends. */
export const EPISODE_TAIL = 0.8;
/** Subtitles show a few words at a time, like the reference videos. */
export const MAX_WORDS_PER_CHUNK = 5;

export interface SubtitleChunk {
  text: string;
  start: number; // frame, absolute
  end: number; // frame, exclusive
}

export interface TimedLine {
  line: Line;
  index: number;
  start: number; // frame, absolute
  speechFrames: number; // frames with voice
  end: number; // frame, exclusive (includes the gap after the line)
  clip: LineAudio | null;
  chunks: SubtitleChunk[];
}

export interface TimedScene {
  scene: Scene;
  start: number;
  end: number;
  lines: TimedLine[];
}

export interface Timeline {
  fps: number;
  durationInFrames: number;
  scenes: TimedScene[];
}

const toFrames = (seconds: number) => Math.max(1, Math.round(seconds * FPS));

/**
 * Splits a line into subtitle chunks of at most `MAX_WORDS_PER_CHUNK`
 * words, preferring to break after punctuation, and times each chunk by
 * its share of the words.
 */
export function chunkSubtitle(text: string, start: number, frames: number): SubtitleChunk[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const groups: string[][] = [];
  let current: string[] = [];
  const ends = (w: string | undefined) => !!w && /[.,!?;:…]$/.test(w);
  for (const [i, word] of words.entries()) {
    current.push(word);
    const punctuated = ends(word);
    // Let a chunk run one word long rather than strand the end of a sentence.
    const full = current.length >= MAX_WORDS_PER_CHUNK && !(current.length === MAX_WORDS_PER_CHUNK && ends(words[i + 1]));
    if (full || (punctuated && current.length >= 2)) {
      groups.push(current);
      current = [];
    }
  }
  if (current.length) {
    // Avoid a lonely last word: merge it into the previous chunk when short.
    if (current.length === 1 && groups.length && groups[groups.length - 1].length < MAX_WORDS_PER_CHUNK + 1) {
      groups[groups.length - 1].push(...current);
    } else {
      groups.push(current);
    }
  }

  const chunks: SubtitleChunk[] = [];
  let cursor = start;
  groups.forEach((group, i) => {
    const share = group.length / words.length;
    const end = i === groups.length - 1 ? start + frames : cursor + Math.max(1, Math.round(frames * share));
    chunks.push({ text: group.join(" "), start: cursor, end });
    cursor = end;
  });
  return chunks;
}

export function buildTimeline(story: Story, episodeNumber: number, manifest: VoiceManifest | null): Timeline {
  const episode = story.episodes.find((e) => e.number === episodeNumber) ?? story.episodes[0];
  const byId = new Map(story.scenes.map((s) => [s.id, s]));
  const scenes: TimedScene[] = [];
  let frame = 0;

  for (const id of episode?.scene_ids ?? []) {
    const scene = byId.get(id);
    if (!scene) continue;
    const sceneStart = frame;
    frame += toFrames(SCENE_LEAD_IN);
    const lines: TimedLine[] = scene.lines.map((line, index) => {
      const clip =
        manifest?.lines.find((l) => l.scene_id === scene.id && l.line_index === index && l.text === line.text) ??
        null;
      const speechFrames = toFrames(clip ? clip.seconds : estimateLineSeconds(line) - 0.4);
      const start = frame;
      frame += speechFrames + toFrames(GAP_AFTER_LINE);
      return { line, index, start, speechFrames, end: frame, clip, chunks: chunkSubtitle(line.text, start, speechFrames) };
    });
    scenes.push({ scene, start: sceneStart, end: frame, lines });
  }

  if (scenes.length) {
    frame += toFrames(EPISODE_TAIL);
    scenes[scenes.length - 1].end = frame;
  }
  return { fps: FPS, durationInFrames: Math.max(frame, 1), scenes };
}

/** What is on screen at `frame`. */
export function frameState(timeline: Timeline, frame: number) {
  const scene = timeline.scenes.find((s) => frame >= s.start && frame < s.end) ?? timeline.scenes.at(-1);
  if (!scene) return null;
  // The line being spoken, or the last one spoken in this scene (so the
  // speaker keeps their face and pose during the gap).
  let line: TimedLine | null = null;
  for (const l of scene.lines) if (frame >= l.start) line = l;
  const speaking = line && frame < line.start + line.speechFrames ? line : null;
  const chunk = speaking?.chunks.find((c) => frame >= c.start && frame < c.end) ?? null;
  return { scene, line, speaking, chunk, sceneProgress: (frame - scene.start) / Math.max(1, scene.end - scene.start) };
}

/** Mouth opening (0..1) for the speaking line at `frame`. */
export function mouthAt(line: TimedLine, frame: number): number {
  const local = frame - line.start;
  if (local < 0 || local >= line.speechFrames) return 0;
  if (line.clip?.envelope.length) return line.clip.envelope[Math.min(local, line.clip.envelope.length - 1)];
  // No recorded voice: a talking rhythm so previews still move.
  return 0.25 + 0.25 * Math.sin(local * 1.3) * Math.sin(local * 0.37 + 1);
}
