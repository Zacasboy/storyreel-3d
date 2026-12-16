import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { SAMPLE_STORY } from "@/lib/story/sample";
import { splitIntoEpisodes } from "@/lib/story/episodes";
import { encodeWav, loudnessEnvelope, trimSilence } from "../audio";
import { synthesizeStory, type SpeechEngine } from "../synthesize";
import { assignVoices } from "../voices";

/** Test engine: a 220 Hz tone, 0.1 s per word, with silence around it. */
function toneEngine(calls: string[]): SpeechEngine {
  return {
    name: "tone",
    async synthesize(text) {
      calls.push(text);
      const rate = 8000;
      const words = text.split(/\s+/).length;
      const samples = new Float32Array(Math.round(rate * (0.2 + words * 0.1)));
      for (let i = Math.round(rate * 0.1); i < samples.length - rate * 0.1; i++) {
        samples[i] = 0.5 * Math.sin((2 * Math.PI * 220 * i) / rate);
      }
      return { samples, sampleRate: rate };
    },
  };
}

const dirs: string[] = [];
async function tempDir() {
  const dir = await mkdtemp(path.join(os.tmpdir(), "voice-"));
  dirs.push(dir);
  return dir;
}
afterEach(async () => {
  for (const d of dirs.splice(0)) await rm(d, { recursive: true, force: true });
});

describe("assignVoices", () => {
  it("gives every character a distinct voice of the right gender, plus a narrator", () => {
    const cast = assignVoices(SAMPLE_STORY.characters);
    const ids = SAMPLE_STORY.characters.map((c) => cast[c.id].voice);
    expect(new Set(ids).size).toBe(ids.length);
    expect(cast.dan.voice.startsWith("am_") || cast.dan.voice.startsWith("bm_")).toBe(true);
    expect(cast.rose.voice.startsWith("af_") || cast.rose.voice.startsWith("bf_")).toBe(true);
    expect(cast.lily.speed).toBeGreaterThan(1);
    expect(cast.narrator).toBeDefined();
  });

  it("keeps a voice the creator chose", () => {
    const cast = assignVoices(SAMPLE_STORY.characters, { rose: { voice: "bf_emma", speed: 0.9 } });
    expect(cast.rose).toEqual({ voice: "bf_emma", speed: 0.9 });
    expect(Object.values(cast).filter((v) => v.voice === "bf_emma")).toHaveLength(1);
  });
});

describe("audio helpers", () => {
  it("writes a valid 16-bit mono WAV header", () => {
    const wav = encodeWav(new Float32Array([0, 0.5, -0.5, 1]), 24000);
    expect(wav.toString("ascii", 0, 4)).toBe("RIFF");
    expect(wav.readUInt32LE(24)).toBe(24000);
    expect(wav.length).toBe(44 + 8);
  });

  it("trims silence and produces a 0..1 envelope that is closed in silence", () => {
    const rate = 3000;
    const s = new Float32Array(rate * 2);
    for (let i = rate / 2; i < rate * 1.5; i++) s[i] = Math.sin(i / 3);
    const trimmed = trimSilence(s, rate);
    expect(trimmed.length).toBeLessThan(rate * 1.2);
    const env = loudnessEnvelope(s, rate);
    expect(env).toHaveLength(60);
    expect(env[0]).toBe(0);
    expect(Math.max(...env)).toBeLessThanOrEqual(1);
    expect(env[30]).toBeGreaterThan(0.5);
  });
});

describe("synthesizeStory", () => {
  it("voices every line once, then reuses unchanged clips", async () => {
    const dir = await tempDir();
    const calls: string[] = [];
    const engine = toneEngine(calls);
    const lineCount = SAMPLE_STORY.scenes.reduce((n, s) => n + s.lines.length, 0);

    const first = await synthesizeStory(SAMPLE_STORY, dir, engine);
    expect(first.generated).toBe(lineCount);
    expect(first.manifest.lines).toHaveLength(lineCount);
    expect(first.manifest.lines.every((l) => l.seconds > 0 && l.envelope.length > 0)).toBe(true);

    const edited = {
      ...SAMPLE_STORY,
      voice_cast: first.cast,
      scenes: SAMPLE_STORY.scenes.map((s) =>
        s.id === "s4" ? { ...s, lines: [{ ...s.lines[0], text: "Pancakes again?" }] } : s,
      ),
    };
    calls.length = 0;
    const second = await synthesizeStory(edited, dir, engine);
    expect(calls).toEqual(["Pancakes again?"]);
    expect(second.reused).toBe(lineCount - 1);

    const wavs = (await readdir(dir)).filter((f) => f.endsWith(".wav"));
    expect(wavs).toHaveLength(lineCount); // the old "Eggs again?" clip was removed
    const manifest = JSON.parse(await readFile(path.join(dir, "manifest.json"), "utf8"));
    expect(manifest.engine).toBe("tone");
  });
});

describe("splitIntoEpisodes with measured durations", () => {
  it("prefers real clip lengths over the estimate", () => {
    const measured = new Map(SAMPLE_STORY.scenes.map((s) => [s.id, 100]));
    const episodes = splitIntoEpisodes(SAMPLE_STORY.scenes, "series", measured);
    expect(episodes.reduce((t, e) => t + e.estimated_seconds, 0)).toBe(500);
    expect(episodes.length).toBe(2);
  });
});
