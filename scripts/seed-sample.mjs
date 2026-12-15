// Writes a hand-made sample story so the studio can be tried without a Claude API key.
// Usage: node scripts/seed-sample.mjs
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const id = "sample-second-verse-00000001";
const now = new Date().toISOString();
const line = (speaker_id, text, emotion = "neutral", action = "none") => ({ speaker_id, text, emotion, action });

const story = {
  id,
  prompt: "Sample story",
  format: "reel",
  created_at: now,
  updated_at: now,
  title: "The Second Verse",
  logline: "A girl finds out why her mom stopped singing, and who still writes her songs.",
  caption: "She gave up the stage for her daughter. The songwriter never gave up on her.",
  hashtags: ["animation", "story", "family", "storytime", "reels"],
  characters: [
    { id: "lily", name: "Lily", role: "Seven-year-old daughter", age_group: "child", gender: "female", skin_tone: "#F2C29B", hair_style: "pigtail_buns", hair_color: "#E8B04A", top_style: "dress", top_color: "#6EA8E0", bottom_color: "#B07CC6", voice: "Bright, curious 7-year-old girl, quick pace." },
    { id: "rose", name: "Rose", role: "Former country singer, Lily's mom", age_group: "adult", gender: "female", skin_tone: "#F0B98F", hair_style: "long_straight", hair_color: "#F2C94C", top_style: "cardigan", top_color: "#3E9C8F", bottom_color: "#F3E9D2", voice: "Warm, tired Southern US woman in her thirties, soft." },
    { id: "cal", name: "Cal", role: "Songwriter who still writes for Rose", age_group: "adult", gender: "male", skin_tone: "#E3A47A", hair_style: "short", hair_color: "#2B1D14", top_style: "jacket", top_color: "#2F56A6", bottom_color: "#1C1F3B", voice: "Low, calm man in his forties, slight Nashville drawl." },
  ],
  locations: [
    { id: "home_living", name: "Living room", kind: "living_room", time_of_day: "night", details: "Old guitar on the wall, toys on the rug." },
    { id: "studio", name: "Studio", kind: "music_studio", time_of_day: "sunset", details: "Mixing desk, a 'Skyline Records' sign." },
  ],
  scenes: [
    { id: "s1", location_id: "home_living", shot: "medium", characters_present: ["lily"], lines: [line("lily", "Mommy, who is Cal? He sends you a song every single year.", "surprised")] },
    { id: "s2", location_id: "home_living", shot: "close_up", characters_present: ["rose"], lines: [line("rose", "I didn't do it for him. I stopped singing for you.", "sad", "arms_crossed"), line("rose", "For years, I told myself that was enough.", "sad")] },
    { id: "s3", location_id: "studio", shot: "medium", characters_present: ["cal"], lines: [line("cal", "I want you to stay and help Mommy sing again. That okay?", "thoughtful")] },
    { id: "s4", location_id: "home_living", shot: "phone_screen", characters_present: [], lines: [line("rose", "Probably not. But if you miss me, we could meet up sometime.", "neutral")] },
  ],
  episodes: [{ number: 1, title: "Part 1", scene_ids: ["s1", "s2", "s3", "s4"], estimated_seconds: 24.6 }],
};

const dir = path.join(process.env.STORYREEL_DATA_DIR ?? "data", "stories", id);
await mkdir(dir, { recursive: true });
await writeFile(path.join(dir, "story.json"), JSON.stringify(story, null, 2));
console.log(`Sample story written to ${dir}`);
