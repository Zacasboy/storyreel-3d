import { tidy } from "./transcript";
import { LANGUAGES, type Settings, type Transcript, type Word } from "./schema";

/**
 * Speech to text on this computer with Whisper, through the same ONNX runtime
 * Kokoro uses. The model downloads from Hugging Face on first use (about
 * 80 MB for "base", 250 MB for "small") and then works offline.
 */
export const WHISPER_SIZES = ["tiny", "base", "small"] as const;
export type WhisperSize = (typeof WHISPER_SIZES)[number];

const configured = process.env.SDF_WHISPER as WhisperSize | undefined;
export const WHISPER_SIZE: WhisperSize = configured && WHISPER_SIZES.includes(configured) ? configured : "base";

const RATE = 16000;
/** Whisper hears 30 seconds at a time. */
const LONGEST = 28;
const SHORTEST = 18;

/**
 * Cuts the audio in windows Whisper can hear at once, each ending at the
 * quietest moment near its limit so no word is split. The library can do this
 * with overlapping windows, but its merge drops speech that repeats itself.
 */
export function speechWindows(samples: Float32Array): { start: number; end: number }[] {
  const windows: { start: number; end: number }[] = [];
  const step = RATE / 10;
  let start = 0;
  while (samples.length - start > LONGEST * RATE) {
    let quietest = Infinity;
    let end = start + LONGEST * RATE;
    for (let at = start + SHORTEST * RATE; at + step <= start + LONGEST * RATE; at += step / 2) {
      let energy = 0;
      for (let i = at; i < at + step; i++) energy += samples[i] * samples[i];
      if (energy < quietest) {
        quietest = energy;
        end = at + step / 2;
      }
    }
    windows.push({ start, end });
    start = end;
  }
  if (samples.length > start) windows.push({ start, end: samples.length });
  return windows;
}

type Chunk = { text: string; timestamp: [number, number | null] };

export async function transcribe(samples: Float32Array, language: Settings["language"], size = WHISPER_SIZE): Promise<Transcript> {
  const { pipeline } = await import("@huggingface/transformers");
  // Loaded per run, not kept: transcribing is rare and the memory is better spent on rendering.
  const recogniser = await pipeline("automatic-speech-recognition", `onnx-community/whisper-${size}_timestamped`, { dtype: "q8", device: "cpu" });
  try {
    const words: Word[] = [];
    for (const { start, end } of speechWindows(samples)) {
      const output = await recogniser(samples.subarray(start, end), {
        language: LANGUAGES[language].toLowerCase(),
        task: "transcribe",
        return_timestamps: "word",
      });
      const chunks = ((Array.isArray(output) ? output[0] : output).chunks ?? []) as unknown as Chunk[];
      const offset = start / RATE;
      const limit = end / RATE;
      for (const { text, timestamp } of chunks) {
        const from = Math.min(limit, offset + timestamp[0]);
        words.push({ text, start: from, end: Math.min(limit, offset + (timestamp[1] ?? timestamp[0] + 0.3)) });
      }
    }
    return { language, backend: `whisper-${size}`, word_timing: true, words: tidy(words) };
  } finally {
    await recogniser.dispose();
  }
}
