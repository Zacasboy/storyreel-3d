import { tidy } from "./transcript";
import { LANGUAGES, type Settings, type Transcript } from "./schema";

/**
 * Speech to text on this computer with Whisper, through the same ONNX runtime
 * Kokoro uses. The model downloads from Hugging Face on first use (about
 * 80 MB for "base", 250 MB for "small") and then works offline.
 */
export const WHISPER_SIZES = ["tiny", "base", "small"] as const;
export type WhisperSize = (typeof WHISPER_SIZES)[number];

const configured = process.env.SDF_WHISPER as WhisperSize | undefined;
export const WHISPER_SIZE: WhisperSize = configured && WHISPER_SIZES.includes(configured) ? configured : "base";

type Chunk = { text: string; timestamp: [number, number | null] };

export async function transcribe(samples: Float32Array, language: Settings["language"], size = WHISPER_SIZE): Promise<Transcript> {
  const { pipeline } = await import("@huggingface/transformers");
  // Loaded per run, not kept: transcribing is rare and the memory is better spent on rendering.
  const recogniser = await pipeline("automatic-speech-recognition", `onnx-community/whisper-${size}_timestamped`, { dtype: "q8", device: "cpu" });
  try {
    const output = await recogniser(samples, {
      language: LANGUAGES[language].toLowerCase(),
      task: "transcribe",
      return_timestamps: "word",
      chunk_length_s: 30,
      stride_length_s: 5,
    });
    const chunks = ((Array.isArray(output) ? output[0] : output).chunks ?? []) as unknown as Chunk[];
    const words = tidy(chunks.map((c) => ({ text: c.text, start: c.timestamp[0], end: c.timestamp[1] ?? c.timestamp[0] + 0.3 })));
    return { language, backend: `whisper-${size}`, word_timing: true, words };
  } finally {
    await recogniser.dispose();
  }
}
