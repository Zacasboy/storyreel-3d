import type { SpeechEngine } from "./synthesize";

/**
 * Kokoro-82M running locally on the CPU through kokoro-js (ONNX).
 * The model (~90 MB, q8) is downloaded from Hugging Face on first use and
 * cached; after that it works offline. Loaded once per server process.
 */
const MODEL_ID = "onnx-community/Kokoro-82M-v1.0-ONNX";

type KokoroModule = typeof import("kokoro-js");
let loading: Promise<InstanceType<KokoroModule["KokoroTTS"]>> | null = null;

async function model() {
  if (!loading) {
    loading = import("kokoro-js").then(({ KokoroTTS }) =>
      KokoroTTS.from_pretrained(MODEL_ID, { dtype: "q8", device: "cpu" }),
    );
    loading.catch(() => {
      loading = null; // allow a retry after a failed download
    });
  }
  return loading;
}

export const kokoroEngine: SpeechEngine = {
  name: "kokoro-82m-v1.0-q8",
  async synthesize(text, { voice, speed }) {
    const tts = await model();
    const audio = await tts.generate(text, { voice: voice as never, speed });
    return { samples: audio.audio, sampleRate: audio.sampling_rate };
  },
};
