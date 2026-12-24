import { TranscriptSchema, type Transcript, type Word } from "./schema";

/** Reading and writing transcripts: SRT, VTT and JSON in, SRT and VTT out. */

export class TranscriptError extends Error {}

const TIME = /(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/;

function parseTime(text: string): number | null {
  const m = text.match(TIME);
  if (!m) return null;
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4].padEnd(3, "0")) / 1000;
}

/** Spreads a subtitle line's time over its words, by length. */
function spreadWords(text: string, start: number, end: number): Word[] {
  const words = text.split(/\s+/).filter(Boolean);
  const weights = words.map((w) => w.length + 2);
  const total = weights.reduce((a, b) => a + b, 0);
  let cursor = start;
  return words.map((word, i) => {
    const from = cursor;
    cursor += ((end - start) * weights[i]) / total;
    return { text: word, start: round(from), end: round(cursor) };
  });
}

export function parseTranscript(raw: string, language: string): Transcript {
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  if (!text) throw new TranscriptError("The transcript is empty.");
  if (text.startsWith("{") || text.startsWith("[")) return parseJson(text, language);

  const words: Word[] = [];
  for (const block of text.split(/\n{2,}/)) {
    const lines = block.split("\n");
    const at = lines.findIndex((l) => l.includes("-->"));
    if (at < 0) continue;
    const [from, to] = lines[at].split("-->");
    const start = parseTime(from);
    const end = parseTime(to);
    if (start === null || end === null || end <= start) continue;
    const body = lines
      .slice(at + 1)
      .join(" ")
      .replace(/<[^>]*>|\{\\[^}]*\}/g, "")
      .trim();
    words.push(...spreadWords(body, start, end));
  }
  if (words.length === 0) {
    throw new TranscriptError("No timed lines found. Use an SRT or VTT file, or JSON with words and times.");
  }
  return { language, backend: text.startsWith("WEBVTT") ? "vtt" : "srt", word_timing: false, words: tidy(words) };
}

function parseJson(text: string, language: string): Transcript {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new TranscriptError("The transcript is not valid JSON.");
  }
  const words = Array.isArray(data) ? data : (data as { words?: unknown }).words;
  const parsed = TranscriptSchema.safeParse({ language, backend: "json", word_timing: true, words });
  if (!parsed.success || parsed.data.words.length === 0) {
    throw new TranscriptError('The JSON needs a "words" list with text, start and end (seconds).');
  }
  return { ...parsed.data, words: tidy(parsed.data.words) };
}

/** Sorts words, drops blanks and removes overlaps, so later steps can trust the order. */
export function tidy(words: Word[]): Word[] {
  const out: Word[] = [];
  for (const w of [...words].sort((a, b) => a.start - b.start)) {
    const text = w.text.trim();
    if (!text) continue;
    const start = Math.max(w.start, out.at(-1)?.end ?? 0);
    out.push({ text, start: round(start), end: round(Math.max(w.end, start + 0.04)) });
  }
  return out;
}

const round = (n: number) => Math.round(n * 1000) / 1000;

export const endsSentence = (word: string) => /[.!?…]["'”’»)]*$/.test(word);

/** Word ranges (inclusive) of sentences: cut at punctuation or at a long gap. */
export function sentences(words: Word[], maxGap = 1.2): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  let start = 0;
  words.forEach((word, i) => {
    const next = words[i + 1];
    if (!next || endsSentence(word.text) || next.start - word.end > maxGap) {
      out.push({ start, end: i });
      start = i + 1;
    }
  });
  return out;
}

export const textOf = (words: Word[], start: number, end: number) =>
  words
    .slice(start, end + 1)
    .map((w) => w.text)
    .join(" ");

export interface Cue {
  text: string;
  start: number;
  end: number;
}

/** Groups timed words into short subtitle cues, breaking at punctuation and pauses. */
export function toCues(words: Word[], maxWords = 6): Cue[] {
  const cues: Cue[] = [];
  let current: Word[] = [];
  words.forEach((word, i) => {
    current.push(word);
    const next = words[i + 1];
    const punctuated = /[.,!?;:…]$/.test(word.text) && current.length >= 2;
    if (!next || current.length >= maxWords || punctuated || next.start - word.end > 0.6) {
      cues.push({ text: current.map((w) => w.text).join(" "), start: current[0].start, end: word.end });
      current = [];
    }
  });
  return cues;
}

function stamp(seconds: number, separator: "," | "."): string {
  const ms = Math.round(seconds * 1000);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${two(Math.floor(ms / 3600000))}:${two(Math.floor(ms / 60000) % 60)}:${two(Math.floor(ms / 1000) % 60)}${separator}${String(ms % 1000).padStart(3, "0")}`;
}

export function toSrt(cues: Cue[]): string {
  return cues.map((c, i) => `${i + 1}\n${stamp(c.start, ",")} --> ${stamp(c.end, ",")}\n${c.text}\n`).join("\n");
}

export function toVtt(cues: Cue[]): string {
  return `WEBVTT\n\n${cues.map((c) => `${stamp(c.start, ".")} --> ${stamp(c.end, ".")}\n${c.text}\n`).join("\n")}`;
}
