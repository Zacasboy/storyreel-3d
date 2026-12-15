import { describe, expect, it } from "vitest";
import {
  EPISODE_MAX_SECONDS,
  EPISODE_MIN_SECONDS,
  estimateSceneSeconds,
  estimateTotalSeconds,
  findStoryProblems,
  splitIntoEpisodes,
} from "../episodes";
import type { GeneratedStory, Scene } from "../schema";

/** A scene with `words` spoken words split over lines of 10 words. */
function scene(id: string, words: number): Scene {
  const lines = [];
  for (let left = words; left > 0; left -= 10) {
    lines.push({
      speaker_id: "ana",
      text: Array.from({ length: Math.min(10, left) }, () => "word").join(" "),
      emotion: "neutral" as const,
      action: "none" as const,
    });
  }
  return { id, location_id: "home", shot: "medium", characters_present: ["ana"], lines };
}

const scenes = (count: number, words: number) => Array.from({ length: count }, (_, i) => scene(`s${i + 1}`, words));

describe("splitIntoEpisodes", () => {
  it("keeps a reel as one episode", () => {
    const episodes = splitIntoEpisodes(scenes(6, 30), "reel");
    expect(episodes).toHaveLength(1);
    expect(episodes[0].scene_ids).toHaveLength(6);
  });

  it("keeps a short series as one episode", () => {
    const all = scenes(4, 100);
    expect(estimateTotalSeconds(all)).toBeLessThan(EPISODE_MAX_SECONDS);
    expect(splitIntoEpisodes(all, "series")).toHaveLength(1);
  });

  it("cuts a 12 minute series into episodes of 3 to 5 minutes, in order, without losing scenes", () => {
    const all = scenes(24, 70); // about 30 s per scene
    const total = estimateTotalSeconds(all);
    expect(total).toBeGreaterThan(11 * 60);

    const episodes = splitIntoEpisodes(all, "series");
    expect(episodes.length).toBeGreaterThanOrEqual(3);
    expect(episodes.flatMap((e) => e.scene_ids)).toEqual(all.map((s) => s.id));
    for (const e of episodes) {
      expect(e.estimated_seconds).toBeLessThanOrEqual(EPISODE_MAX_SECONDS);
      expect(e.estimated_seconds).toBeGreaterThanOrEqual(EPISODE_MIN_SECONDS);
    }
    expect(episodes.map((e) => e.number)).toEqual(episodes.map((_, i) => i + 1));
  });

  it("gives an over-long scene its own episode", () => {
    const all = [scene("s1", 60), scene("s2", 900), scene("s3", 60)];
    expect(estimateSceneSeconds(all[1])).toBeGreaterThan(EPISODE_MAX_SECONDS);
    const episodes = splitIntoEpisodes(all, "series");
    expect(episodes.some((e) => e.scene_ids.length === 1 && e.scene_ids[0] === "s2")).toBe(true);
  });
});

describe("findStoryProblems", () => {
  const base: GeneratedStory = {
    title: "T",
    logline: "L",
    caption: "C",
    hashtags: [],
    characters: [
      {
        id: "ana",
        name: "Ana",
        role: "mom",
        age_group: "adult",
        gender: "female",
        skin_tone: "#E8A27C",
        hair_style: "bob",
        hair_color: "#222222",
        top_style: "cardigan",
        top_color: "#3E9C8F",
        bottom_color: "#F3E9D2",
        voice: "warm",
      },
    ],
    locations: [{ id: "home", name: "Home", kind: "living_room", time_of_day: "night", details: "" }],
    scenes: [scene("s1", 20)],
  };

  it("accepts a consistent story", () => {
    expect(findStoryProblems(base)).toEqual([]);
  });

  it("reports unknown speakers, locations and duplicate scene ids", () => {
    const broken: GeneratedStory = {
      ...base,
      scenes: [
        { ...scene("s1", 10), location_id: "moon" },
        { ...scene("s1", 10), lines: [{ speaker_id: "bob", text: "hi", emotion: "happy", action: "wave" }] },
      ],
    };
    const problems = findStoryProblems(broken).join(" ");
    expect(problems).toContain("unknown location 'moon'");
    expect(problems).toContain("unknown speaker 'bob'");
    expect(problems).toContain("s1 is used twice");
  });

  it("accepts the narrator as a speaker", () => {
    const story = { ...base, scenes: [{ ...scene("s1", 0), lines: [{ speaker_id: "narrator", text: "Years later.", emotion: "neutral" as const, action: "none" as const }] }] };
    expect(findStoryProblems(story)).toEqual([]);
  });
});
