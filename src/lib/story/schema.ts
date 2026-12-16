import { z } from "zod";

/**
 * The story format is the contract between the four stages of the pipeline:
 * scripting (this step) writes it, voicing reads `lines`, animation reads
 * `characters`, `locations` and `scenes`, and scheduling reads `episodes`.
 *
 * Fields use closed enums wherever the 3D renderer has to map a value to an
 * asset (hair style, location kind, shot, emotion), so the model can never
 * ask for something the renderer cannot draw.
 */

export const HAIR_STYLES = [
  "short",
  "buzz",
  "bob",
  "long_straight",
  "long_wavy",
  "ponytail",
  "pigtail_buns",
  "curly",
  "bald",
] as const;

export const TOP_STYLES = ["tshirt", "shirt", "jacket", "hoodie", "dress", "cardigan", "suit"] as const;

export const LOCATION_KINDS = [
  "living_room",
  "kitchen",
  "bedroom",
  "street",
  "music_studio",
  "office",
  "car",
  "park",
  "school",
  "cafe",
] as const;

export const TIMES_OF_DAY = ["morning", "day", "sunset", "night"] as const;

export const SHOTS = ["close_up", "medium", "wide", "two_shot", "over_shoulder", "phone_screen"] as const;

export const EMOTIONS = [
  "neutral",
  "happy",
  "sad",
  "crying",
  "angry",
  "surprised",
  "scared",
  "tired",
  "smug",
  "thoughtful",
] as const;

export const ACTIONS = ["none", "arms_crossed", "wave", "point", "shrug", "sit", "walk_in", "walk_out", "hug", "look_away"] as const;

export const NARRATOR_ID = "narrator";

export const CharacterSchema = z.object({
  id: z.string().describe("Short lowercase slug, e.g. 'emma'. Never 'narrator'."),
  name: z.string(),
  role: z.string().describe("One line: who they are in the story."),
  age_group: z.enum(["child", "teen", "adult", "elder"]),
  gender: z.enum(["female", "male", "nonbinary"]),
  skin_tone: z.string().describe("Hex colour, e.g. '#E8A27C'."),
  hair_style: z.enum(HAIR_STYLES),
  hair_color: z.string().describe("Hex colour."),
  top_style: z.enum(TOP_STYLES),
  top_color: z.string().describe("Hex colour."),
  bottom_color: z.string().describe("Hex colour."),
  voice: z
    .string()
    .describe("Voice casting note for text-to-speech: age, tone, accent, pace. English."),
});

export const LocationSchema = z.object({
  id: z.string().describe("Short lowercase slug, e.g. 'home_kitchen'."),
  name: z.string(),
  kind: z.enum(LOCATION_KINDS),
  time_of_day: z.enum(TIMES_OF_DAY),
  details: z.string().describe("One line of set dressing, e.g. 'guitar on the wall, toys on the rug'."),
});

export const LineSchema = z.object({
  speaker_id: z.string().describe("A character id, or 'narrator' for voice-over."),
  text: z.string().describe("Spoken English. One or two short sentences, at most about 20 words."),
  emotion: z.enum(EMOTIONS),
  action: z.enum(ACTIONS),
});

export const SceneSchema = z.object({
  id: z.string().describe("Sequential id: 's1', 's2', ..."),
  location_id: z.string(),
  shot: z.enum(SHOTS),
  characters_present: z.array(z.string()).describe("Character ids visible in the scene."),
  lines: z.array(LineSchema),
});

/** What Claude writes. Episodes are cut afterwards, in code. */
export const GeneratedStorySchema = z.object({
  title: z.string(),
  logline: z.string().describe("One sentence hook for the post caption."),
  characters: z.array(CharacterSchema),
  locations: z.array(LocationSchema),
  scenes: z.array(SceneSchema),
  caption: z.string().describe("Social caption for the post, English, under 200 characters."),
  hashtags: z.array(z.string()).describe("5 to 8 hashtags without the # sign."),
});

export const EpisodeSchema = z.object({
  number: z.number().int(),
  title: z.string(),
  scene_ids: z.array(z.string()),
  estimated_seconds: z.number(),
});

export const StoryFormatSchema = z.enum(["reel", "series"]);

export const VoiceSettingSchema = z.object({
  voice: z.string(),
  speed: z.number().min(0.5).max(2),
});

export const StorySchema = GeneratedStorySchema.extend({
  id: z.string(),
  prompt: z.string(),
  format: StoryFormatSchema,
  created_at: z.string(),
  updated_at: z.string(),
  episodes: z.array(EpisodeSchema),
  /** TTS voice per character id (plus "narrator"). Filled in by the voice step. */
  voice_cast: z.record(z.string(), VoiceSettingSchema).optional(),
});

export type Character = z.infer<typeof CharacterSchema>;
export type Location = z.infer<typeof LocationSchema>;
export type Line = z.infer<typeof LineSchema>;
export type Scene = z.infer<typeof SceneSchema>;
export type GeneratedStory = z.infer<typeof GeneratedStorySchema>;
export type Episode = z.infer<typeof EpisodeSchema>;
export type StoryFormat = z.infer<typeof StoryFormatSchema>;
export type Story = z.infer<typeof StorySchema>;
