import { describe, expect, it } from "vitest";
import { SAMPLE_STORY } from "@/lib/story/sample";
import type { VoiceManifest } from "@/lib/voice/manifest";
import { buildTimeline, chunkSubtitle, FPS, frameState, mouthAt } from "../timeline";

describe("chunkSubtitle", () => {
  it("breaks after punctuation and keeps sentence ends together", () => {
    const chunks = chunkSubtitle("I didn't do it for him. I stopped singing for you.", 0, 100);
    expect(chunks.map((c) => c.text)).toEqual(["I didn't do it for him.", "I stopped singing for you."]);
  });

  it("covers the whole speech time without gaps", () => {
    const chunks = chunkSubtitle("I want you to stay and help Mommy sing again. That okay?", 10, 90);
    expect(chunks[0].start).toBe(10);
    expect(chunks.at(-1)!.end).toBe(100);
    for (let i = 1; i < chunks.length; i++) expect(chunks[i].start).toBe(chunks[i - 1].end);
    expect(chunks.every((c) => c.text.split(" ").length <= 6)).toBe(true);
  });
});

describe("buildTimeline", () => {
  it("lays scenes and lines end to end and ends with a tail", () => {
    const t = buildTimeline(SAMPLE_STORY, 1, null);
    expect(t.scenes.map((s) => s.scene.id)).toEqual(SAMPLE_STORY.episodes[0].scene_ids);
    for (let i = 1; i < t.scenes.length; i++) expect(t.scenes[i].start).toBe(t.scenes[i - 1].end);
    expect(t.scenes.at(-1)!.end).toBe(t.durationInFrames);
  });

  it("uses recorded clip lengths and envelopes when the text matches", () => {
    const manifest: VoiceManifest = {
      engine: "test",
      envelope_fps: FPS,
      created_at: "",
      lines: [
        { scene_id: "s1", line_index: 0, speaker_id: "dan", text: SAMPLE_STORY.scenes[0].lines[0].text, voice: "am_michael", file: "a.wav", seconds: 2, envelope: Array(60).fill(0.8), hash: "x" },
      ],
    };
    const t = buildTimeline(SAMPLE_STORY, 1, manifest);
    const line = t.scenes[0].lines[0];
    expect(line.speechFrames).toBe(60);
    expect(line.clip?.file).toBe("a.wav");
    expect(mouthAt(line, line.start + 5)).toBe(0.8);
    expect(mouthAt(line, line.start + 61)).toBe(0);

    const state = frameState(t, line.start + 10)!;
    expect(state.speaking?.line.speaker_id).toBe("dan");
    expect(state.chunk?.text).toBeTruthy();
  });
});
