import type { Beat, Clip, ClipBeat, Settings } from "./schema";

/**
 * Creativity level as a filter over the director's plan. The plan is always
 * written at full richness; the level decides how much of it is shown.
 */
export const LEVELS = [
  { name: "Original", does: "Only the cut. No text, no effects." },
  { name: "Clean", does: "Cut, trimmed pauses and subtitles." },
  { name: "Dynamic", does: "Adds slow zooms and highlighted keywords." },
  { name: "Editorial", does: "Animated typography, coloured pages and framed footage." },
  { name: "Creative", does: "Adds moving illustrations tied to what is said." },
  { name: "Reimagined", does: "Illustrations replace the footage wherever there is one." },
] as const;

/** Motifs made of the words themselves, allowed from level 3. */
const TYPE_MOTIFS: Beat["motif"][] = ["slice", "cross_out", "lights_out"];

export type TextMode = "none" | "subtitles" | "highlighted" | "typography";

export interface LookBeat extends ClipBeat {
  text: TextMode;
}

export function levelOf(settings: Settings, clip: Clip, beat: ClipBeat): number {
  return beat.level ?? clip.level ?? settings.level;
}

export function applyLevel(beat: ClipBeat, level: number): LookBeat {
  if (level <= 2) {
    return {
      ...beat,
      text: level === 0 ? "none" : level === 1 ? "subtitles" : "highlighted",
      background: "ink",
      footage: "full",
      motif: "none",
      ghost_word: false,
      camera: level === 2 ? beat.camera : "still",
      transition: "cut",
    };
  }
  if (level === 3) {
    const motif = TYPE_MOTIFS.includes(beat.motif) ? beat.motif : "none";
    // Without its illustration the beat would be empty, so bring the speaker back.
    const footage = beat.footage === "hidden" && motif === "none" ? "framed" : beat.footage;
    return { ...beat, text: "typography", motif, footage };
  }
  const footage = level === 5 && beat.motif !== "none" && beat.motif !== "photos" ? "hidden" : beat.footage;
  return { ...beat, text: "typography", footage };
}
