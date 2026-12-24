import { applyLevel, levelOf, type LookBeat } from "./levels";
import type { Analysis, Clip, Settings, Word } from "./schema";
import { toCues, type Cue } from "./transcript";

/**
 * Frame-exact plan of one clip: which pieces of the source play, when each
 * word is spoken in the output, and which beat is on screen. Pure data,
 * shared by the preview, the renderer and the tests.
 */

export const FPS = 30;
/** Room left around speech at the clip's edges and around a trimmed pause. */
const EDGE = 0.12;
const TAIL = 0.45;
/** Silences shorter than this are breathing and stay as they are. */
const MIN_PAUSE = 0.45;

export interface Piece {
  /** Seconds in the source video. */
  source: number;
  from: number;
  frames: number;
}

export interface TimedWord {
  index: number;
  text: string;
  from: number;
  to: number;
  weight: "normal" | "strong" | "hero" | "accent";
}

export interface TimedBeat {
  look: LookBeat;
  from: number;
  frames: number;
  words: TimedWord[];
}

export interface ClipTimeline {
  fps: number;
  durationInFrames: number;
  pieces: Piece[];
  beats: TimedBeat[];
  /** Subtitles in output time, seconds. */
  cues: Cue[];
  /** Seconds of pauses taken out. */
  trimmed: number;
}

export interface TimelineInput {
  clip: Clip;
  settings: Settings;
  /** Transcript words; `firstWord` is the transcript index of words[0]. */
  words: Word[];
  firstWord?: number;
  silences: Analysis["silences"];
  sourceSeconds: number;
}

export function buildClipTimeline(input: TimelineInput): ClipTimeline {
  const { clip, settings, words, firstWord = 0, silences, sourceSeconds } = input;
  const word = (i: number) => words[i - firstWord];
  const clipLevel = clip.level ?? settings.level;

  const start = Math.max(0, word(clip.start_word).start - EDGE, word(clip.start_word - 1)?.end ?? 0);
  const following = word(clip.end_word + 1)?.start ?? Infinity;
  const end = Math.min(sourceSeconds, word(clip.end_word).end + TAIL, Math.max(following, word(clip.end_word).end));

  // Take out silences that fall between two words. Silence measured from the
  // audio is trusted over word times, which speech models only estimate.
  const removed: { start: number; end: number }[] = [];
  if (settings.cut_pauses && clipLevel >= 1) {
    const heldAfter = new Set(clip.beats.filter((b) => b.hold_pause_after).map((b) => b.end_word));
    for (let i = clip.start_word; i < clip.end_word; i++) {
      if (heldAfter.has(i)) continue;
      const a = word(i);
      const b = word(i + 1);
      const middle = (a.start + a.end) / 2;
      const nextMiddle = (b.start + b.end) / 2;
      const quiet = silences.find((s) => s.start >= middle && s.end <= nextMiddle && s.end - s.start >= MIN_PAUSE);
      if (quiet) removed.push({ start: quiet.start + EDGE, end: quiet.end - EDGE });
    }
  }

  const pieces: Piece[] = [];
  let cursor = start;
  let frame = 0;
  for (const cut of [...removed, { start: end, end }]) {
    const frames = Math.round((cut.start - cursor) * FPS);
    if (frames > 0) {
      pieces.push({ source: cursor, from: frame, frames });
      frame += frames;
    }
    cursor = cut.end;
  }
  const durationInFrames = Math.max(1, frame);

  const toFrame = (seconds: number) => {
    let piece = pieces[0];
    for (const p of pieces) if (seconds >= p.source) piece = p;
    if (!piece) return 0;
    return piece.from + Math.min(piece.frames, Math.max(0, Math.round((seconds - piece.source) * FPS)));
  };

  const beats: TimedBeat[] = clip.beats.map((beat) => {
    const weights = new Map(beat.emphasis.map((e) => [e.word, e.weight]));
    const timed: TimedWord[] = [];
    for (let i = beat.start_word; i <= beat.end_word; i++) {
      const w = word(i);
      const from = toFrame(w.start);
      timed.push({ index: i, text: w.text, from, to: Math.max(from + 1, toFrame(w.end)), weight: weights.get(i) ?? "normal" });
    }
    return { look: applyLevel(beat, levelOf(settings, clip, beat)), from: 0, frames: 0, words: timed };
  });
  // Each beat comes in two frames before its first word and stays until the next one.
  beats.forEach((beat, i) => {
    beat.from = i === 0 ? 0 : Math.max(beats[i - 1].from + 1, beat.words[0].from - 2);
  });
  beats.forEach((beat, i) => {
    beat.frames = Math.max(1, (beats[i + 1]?.from ?? durationInFrames) - beat.from);
  });

  const spoken = beats.flatMap((b) => b.words).map((w) => ({ text: w.text, start: w.from / FPS, end: w.to / FPS }));
  return {
    fps: FPS,
    durationInFrames,
    pieces,
    beats,
    cues: toCues(spoken),
    trimmed: Math.round(removed.reduce((s, r) => s + r.end - r.start, 0) * 100) / 100,
  };
}
