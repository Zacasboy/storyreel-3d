/**
 * Small audio helpers that need no dependencies: WAV encoding and the
 * loudness envelope that drives mouth movement in the animation.
 */

export const ENVELOPE_FPS = 30;

/** 16-bit PCM mono WAV. */
export function encodeWav(samples: Float32Array, sampleRate: number): Buffer {
  const bytes = samples.length * 2;
  const buffer = Buffer.alloc(44 + bytes);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + bytes, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(bytes, 40);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(Math.round(s < 0 ? s * 0x8000 : s * 0x7fff), 44 + i * 2);
  }
  return buffer;
}

/**
 * Mouth-opening curve, one value per video frame (30 fps), from 0 to 1.
 * RMS per frame, normalised to the clip's loud parts, with a little
 * smoothing so the mouth does not flicker.
 */
export function loudnessEnvelope(samples: Float32Array, sampleRate: number, fps = ENVELOPE_FPS): number[] {
  const window = Math.max(1, Math.round(sampleRate / fps));
  const frames = Math.ceil(samples.length / window);
  const rms: number[] = [];
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    const start = f * window;
    const end = Math.min(samples.length, start + window);
    for (let i = start; i < end; i++) sum += samples[i] * samples[i];
    rms.push(Math.sqrt(sum / Math.max(1, end - start)));
  }
  const sorted = [...rms].sort((a, b) => a - b);
  const loud = sorted[Math.floor(sorted.length * 0.9)] || 1;
  const gate = loud * 0.12;
  const out: number[] = [];
  let prev = 0;
  for (const v of rms) {
    const level = v < gate ? 0 : Math.min(1, v / loud);
    prev = prev * 0.35 + level * 0.65;
    out.push(Math.round(prev * 100) / 100);
  }
  return out;
}

/** Removes leading and trailing near-silence, keeping a short pad. */
export function trimSilence(samples: Float32Array, sampleRate: number, padSeconds = 0.05): Float32Array {
  const threshold = 0.01;
  let start = 0;
  while (start < samples.length && Math.abs(samples[start]) < threshold) start++;
  let end = samples.length - 1;
  while (end > start && Math.abs(samples[end]) < threshold) end--;
  const pad = Math.round(sampleRate * padSeconds);
  return samples.slice(Math.max(0, start - pad), Math.min(samples.length, end + pad + 1));
}
