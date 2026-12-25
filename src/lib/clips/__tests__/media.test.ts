import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { encodeWav } from "@/lib/voice/audio";
import { analyse, findShots, MediaError, parseSilences, probe, speechSamples } from "../media";
import { speechWindows } from "../whisper";

let dir: string;
let wav: string;

// Tone, one second of silence, tone.
beforeAll(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "clips-"));
  wav = path.join(dir, "source.wav");
  const rate = 16000;
  const samples = new Float32Array(rate * 3);
  for (let i = 0; i < samples.length; i++) {
    const s = i / rate;
    samples[i] = s >= 1 && s < 2 ? 0 : 0.5 * Math.sin(2 * Math.PI * 220 * s);
  }
  await fs.writeFile(wav, encodeWav(samples, rate));
});
afterAll(() => fs.rm(dir, { recursive: true, force: true }));

describe("media", () => {
  it("probes a real file and refuses something that is not media", async () => {
    expect(await probe(wav)).toMatchObject({ seconds: 3, has_audio: true, has_video: false });
    const fake = path.join(dir, "fake.mp4");
    await fs.writeFile(fake, "not a video");
    await expect(probe(fake)).rejects.toThrow(MediaError);
  });

  it("reads speech samples and finds the silence", async () => {
    const samples = await speechSamples(wav);
    expect(samples.length / 16000).toBeCloseTo(3, 1);
    expect(Math.max(...samples.slice(0, 1000))).toBeGreaterThan(0.4);
    const { silences, shots } = await analyse(wav, { seconds: 3, has_audio: true, has_video: false });
    expect(shots).toEqual([]);
    expect(silences).toHaveLength(1);
    expect(silences[0].start).toBeCloseTo(1, 1);
    expect(silences[0].end).toBeCloseTo(2, 1);
  });

  it("closes a silence that lasts to the end of the file", () => {
    expect(parseSilences("x silence_start: -0.01\n silence_end: 1.5 | silence_duration: 1.5\n silence_start: 8", 10)).toEqual([
      { start: 0, end: 1.5 },
      { start: 8, end: 10 },
    ]);
  });

  it("finds a camera cut but not a steady change", () => {
    const frame = (v: number) => Buffer.alloc(4, v);
    expect(findShots(Buffer.concat([10, 10, 11, 10, 200, 200, 201, 200].map(frame)), 2, 2, 4)).toEqual([1]);
    expect(findShots(Buffer.concat([0, 25, 50, 75, 100, 125, 150].map(frame)), 2, 2, 4)).toEqual([]);
  });

  it("cuts long speech at quiet moments, with nothing lost or repeated", () => {
    const rate = 16000;
    const samples = new Float32Array(rate * 70).fill(0.3);
    samples.fill(0, rate * 22, rate * 22.4);
    const windows = speechWindows(samples);
    expect(windows[0].end / rate).toBeCloseTo(22.2, 0);
    expect(windows[0].start).toBe(0);
    expect(windows.at(-1)!.end).toBe(samples.length);
    windows.forEach((w, i) => {
      expect((w.end - w.start) / rate).toBeLessThanOrEqual(28);
      if (i) expect(w.start).toBe(windows[i - 1].end);
    });
    expect(speechWindows(new Float32Array(rate * 5))).toEqual([{ start: 0, end: rate * 5 }]);
  });
});
