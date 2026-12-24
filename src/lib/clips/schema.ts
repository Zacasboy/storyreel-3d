import { z } from "zod";

/**
 * The clip plan is the contract of the clips engine, the way the story JSON is
 * for stories: the director (Claude, a pasted answer or the basic rules)
 * writes it, the studio edits it and the renderer draws it.
 *
 * Two rules shape it:
 * - The speaker's words are never rewritten. Clips and beats point at words of
 *   the transcript by index, so on-screen text always comes from the speech.
 * - Everything the renderer has to draw is a closed enum.
 */

// ---------- Transcript ----------

export const WordSchema = z.object({ text: z.string(), start: z.number(), end: z.number() });
export const TranscriptSchema = z.object({
  language: z.string(),
  /** Where it came from: "whisper-base", "srt", "vtt" or "json". */
  backend: z.string(),
  /** False when word times were spread over a subtitle line instead of measured. */
  word_timing: z.boolean(),
  words: z.array(WordSchema),
});
export type Word = z.infer<typeof WordSchema>;
export type Transcript = z.infer<typeof TranscriptSchema>;

// ---------- Plan ----------

export const ROLES = [
  "hook",
  "context",
  "problem",
  "explanation",
  "example",
  "evidence",
  "conflict",
  "revelation",
  "conclusion",
  "call_to_action",
] as const;

export const TONES = ["neutral", "curious", "tense", "frustrated", "sad", "hopeful", "triumphant", "humorous", "urgent", "calm"] as const;

/** Moving illustration for an idea. Drawn in src/clips/Motif.tsx. */
export const MOTIFS = [
  "none",
  "multiply",
  "miss",
  "score",
  "rise",
  "fall",
  "clock",
  "alone",
  "grow",
  "photos",
  "diagram",
  "lights_out",
  "reveal",
  "slice",
  "cross_out",
  "versus",
  "chart_up",
  "chart_down",
] as const;

/** The thing a motif multiplies, throws, lifts or compares. */
export const OBJECTS = ["ball", "paper", "coin", "book", "bulb", "heart", "phone", "person", "star", "gear"] as const;

export const BACKGROUNDS = ["paper", "ink", "accent"] as const;
export const FOOTAGE = ["full", "circle", "framed", "hidden"] as const;
export const TEXT_POSITIONS = ["top", "middle", "bottom"] as const;
export const CAMERAS = ["still", "push_in", "pull_out"] as const;
export const TRANSITIONS = ["cut", "slide", "fade", "circle_wipe"] as const;
export const EMPHASIS = ["strong", "hero", "accent"] as const;

export const BeatSchema = z.object({
  start_word: z.number().int().describe("Index of the first transcript word of this beat."),
  end_word: z.number().int().describe("Index of the last word of this beat, inclusive."),
  role: z.enum(ROLES),
  tone: z.enum(TONES),
  concept: z.string().describe("The idea to make visible, in 2 to 5 words."),
  reason: z.string().describe("One sentence: why this picture helps this sentence."),
  background: z.enum(BACKGROUNDS),
  footage: z.enum(FOOTAGE),
  motif: z.enum(MOTIFS),
  object: z.enum(OBJECTS),
  text_position: z.enum(TEXT_POSITIONS),
  emphasis: z
    .array(z.object({ word: z.number().int().describe("Transcript word index inside this beat."), weight: z.enum(EMPHASIS) }))
    .describe("Words to stress. Motifs move in time with these words."),
  ghost_word: z.boolean().describe("Show the main word huge and faint behind the picture."),
  camera: z.enum(CAMERAS),
  transition: z.enum(TRANSITIONS).describe("How this beat comes in."),
  hold_pause_after: z.boolean().describe("True to keep the silence after this beat because it carries meaning."),
  asset_wish: z.string().nullable().describe("A photo or B-roll shot that would beat the built-in motif, or null."),
});

export const ScoresSchema = z.object({
  clarity: z.number().min(0).max(100),
  standalone: z.number().min(0).max(100),
  educational: z.number().min(0).max(100),
  retention: z.number().min(0).max(100),
  opening: z.number().min(0).max(100),
  visual: z.number().min(0).max(100),
});

export const PlannedClipSchema = z.object({
  title: z.string(),
  topic: z.string(),
  start_word: z.number().int(),
  end_word: z.number().int().describe("Inclusive."),
  scores: ScoresSchema,
  reason: z.string().describe("Why this moment deserves to be a clip."),
  context_warning: z
    .string()
    .nullable()
    .describe("What a viewer could misunderstand without the rest of the video, or a claim to verify. Null if none."),
  caption: z.string(),
  hashtags: z.array(z.string()).describe("5 to 8, without the # sign."),
  beats: z.array(BeatSchema),
});

/** What the director writes. */
export const ClipPlanSchema = z.object({
  summary: z.string().describe("What the video is about, in two sentences."),
  clips: z.array(PlannedClipSchema),
});

export type Beat = z.infer<typeof BeatSchema>;
export type Scores = z.infer<typeof ScoresSchema>;
export type PlannedClip = z.infer<typeof PlannedClipSchema>;
export type ClipPlan = z.infer<typeof ClipPlanSchema>;

// ---------- Project ----------

export const LANGUAGES = { pt: "Portuguese", en: "English", es: "Spanish", fr: "French" } as const;

export const TARGETS = {
  "15-30": [15, 30],
  "30-60": [30, 60],
  "60-180": [60, 180],
  "180-300": [180, 300],
} as const;

export const STYLE_IDS = ["editorial_red", "sunset", "electric_blue", "mono"] as const;

/** Creativity is a filter over the plan (see levels.ts), so changing it is instant and free. */
export const LevelSchema = z.number().int().min(0).max(5);

export const SettingsSchema = z.object({
  language: z.enum(Object.keys(LANGUAGES) as [keyof typeof LANGUAGES, ...(keyof typeof LANGUAGES)[]]),
  topic: z.string().max(500),
  target: z.enum(Object.keys(TARGETS) as [keyof typeof TARGETS, ...(keyof typeof TARGETS)[]]),
  style: z.enum(STYLE_IDS),
  level: LevelSchema,
  /** "crop" fills the vertical frame; "fit" shows the whole picture over a blurred copy. */
  framing: z.enum(["crop", "fit"]),
  focus_x: z.number().min(0).max(1),
  focus_y: z.number().min(0).max(1),
  zoom: z.number().min(1).max(4),
  cut_pauses: z.boolean(),
  /** What the creator says about their right to reuse the video. */
  rights: z.enum(["unknown", "own", "licensed", "public_domain"]),
  /** Shown small on every clip when set, e.g. "White House video, 2009". */
  credit: z.string().max(80),
});

export const DEFAULT_SETTINGS: Settings = {
  language: "pt",
  topic: "",
  target: "30-60",
  style: "editorial_red",
  level: 3,
  framing: "crop",
  focus_x: 0.5,
  focus_y: 0.5,
  zoom: 1,
  cut_pauses: true,
  rights: "unknown",
  credit: "",
};

export const ClipSchema = PlannedClipSchema.extend({
  id: z.string(),
  /** Weighted total of the scores: an editorial guide, not a prediction of views. */
  total: z.number(),
  /** Overrides the project's creativity level for this clip. */
  level: LevelSchema.nullable(),
  beats: z.array(BeatSchema.extend({ level: LevelSchema.nullable().default(null) })),
});

export const SourceSchema = z.object({
  file: z.string(),
  original_name: z.string(),
  sha256: z.string(),
  bytes: z.number(),
  seconds: z.number(),
  width: z.number(),
  height: z.number(),
  fps: z.number(),
  has_video: z.boolean(),
  has_audio: z.boolean(),
});

export const ProjectSchema = z.object({
  id: z.string(),
  title: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
  source: SourceSchema,
  settings: SettingsSchema,
  summary: z.string(),
  plan_source: z.enum(["claude", "pasted", "basic"]).nullable(),
  clips: z.array(ClipSchema),
});

export type Settings = z.infer<typeof SettingsSchema>;
export type Clip = z.infer<typeof ClipSchema>;
export type ClipBeat = Clip["beats"][number];
export type Source = z.infer<typeof SourceSchema>;
export type ClipProject = z.infer<typeof ProjectSchema>;

/** Signals measured from the file itself, cached in analysis.json. Seconds. */
export interface Analysis {
  silences: { start: number; end: number }[];
  shots: number[];
}
