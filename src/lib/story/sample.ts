import type { Line, Story } from "./schema";

const line = (speaker_id: string, text: string, emotion: Line["emotion"] = "neutral", action: Line["action"] = "none"): Line => ({
  speaker_id,
  text,
  emotion,
  action,
});

/** A hand-written story used by the seed script, the render lab and tests. */
export const SAMPLE_STORY: Story = {
  id: "sample-second-verse-00000001",
  prompt: "Sample story",
  format: "reel",
  created_at: "2026-12-15T00:00:00.000Z",
  updated_at: "2026-12-15T00:00:00.000Z",
  title: "The Second Verse",
  logline: "A girl finds out why her mom stopped singing, and who still writes her songs.",
  caption: "She gave up the stage for her daughter. The songwriter never gave up on her.",
  hashtags: ["animation", "story", "family", "storytime", "reels"],
  characters: [
    { id: "lily", name: "Lily", role: "Seven-year-old daughter", age_group: "child", gender: "female", skin_tone: "#F2B98C", hair_style: "pigtail_buns", hair_color: "#E8B04A", top_style: "dress", top_color: "#6EA8E0", bottom_color: "#D9667A", voice: "Bright, curious 7-year-old girl, quick pace." },
    { id: "rose", name: "Rose", role: "Former country singer, Lily's mom", age_group: "adult", gender: "female", skin_tone: "#F0A878", hair_style: "long_straight", hair_color: "#F2C14C", top_style: "cardigan", top_color: "#3E9C7F", bottom_color: "#F3E9D2", voice: "Warm, tired Southern US woman in her thirties, soft." },
    { id: "dan", name: "Dan", role: "Lily's dad", age_group: "adult", gender: "male", skin_tone: "#EE9A5E", hair_style: "short", hair_color: "#3A2418", top_style: "shirt", top_color: "#1E2550", bottom_color: "#20223A", voice: "Easygoing man in his thirties, gentle, a little teasing." },
    { id: "cal", name: "Cal", role: "Songwriter who still writes for Rose", age_group: "adult", gender: "male", skin_tone: "#E89A66", hair_style: "short", hair_color: "#2B1D14", top_style: "jacket", top_color: "#2F56B6", bottom_color: "#1C1F3B", voice: "Low, calm man in his forties, slight Nashville drawl." },
  ],
  locations: [
    { id: "home_living", name: "Living room", kind: "living_room", time_of_day: "day", details: "Old guitar on the wall, toys on the rug." },
    { id: "studio", name: "Studio", kind: "music_studio", time_of_day: "sunset", details: "Mixing desk, a records sign." },
  ],
  scenes: [
    { id: "s1", location_id: "home_living", shot: "medium", characters_present: ["dan"], lines: [line("dan", "You're an angel, you know that?", "neutral", "shrug")] },
    { id: "s2", location_id: "home_living", shot: "medium", characters_present: ["rose"], lines: [line("rose", "I didn't do it for him. I stopped singing for you.", "sad", "arms_crossed"), line("rose", "For years, I told myself that was enough.", "crying")] },
    { id: "s3", location_id: "studio", shot: "medium", characters_present: ["cal"], lines: [line("cal", "I want you to stay and help Mommy sing again. That okay?", "thoughtful")] },
    { id: "s4", location_id: "home_living", shot: "close_up", characters_present: ["lily"], lines: [line("lily", "Eggs again?", "tired")] },
    { id: "s5", location_id: "home_living", shot: "two_shot", characters_present: ["lily", "dan"], lines: [line("dan", "Okay. Be careful out there.", "happy", "wave")] },
  ],
  episodes: [{ number: 1, title: "Part 1", scene_ids: ["s1", "s2", "s3", "s4", "s5"], estimated_seconds: 30 }],
};
