import { ClipPlanSchema, TARGETS, type Beat, type Clip, type ClipPlan, type PlannedClip, type Scores, type Settings, type Word } from "./schema";
import { endsSentence } from "./transcript";

/** Editorial weights. They add up to 1. */
export const SCORE_WEIGHTS: Record<keyof Scores, number> = {
  clarity: 0.25,
  standalone: 0.2,
  educational: 0.2,
  retention: 0.15,
  opening: 0.1,
  visual: 0.1,
};

export function totalScore(scores: Scores): number {
  const keys = Object.keys(SCORE_WEIGHTS) as (keyof Scores)[];
  return Math.round(keys.reduce((sum, k) => sum + scores[k] * SCORE_WEIGHTS[k], 0));
}

export class PlanError extends Error {}

/** Parses an answer pasted from a chat app: tolerates code fences and text around the JSON. */
export function parsePastedPlan(text: string): ClipPlan {
  const from = text.indexOf("{");
  const to = text.lastIndexOf("}");
  if (from < 0 || to <= from) throw new PlanError("No JSON found in the pasted answer. Paste the whole reply.");
  let data: unknown;
  try {
    data = JSON.parse(text.slice(from, to + 1));
  } catch (error) {
    throw new PlanError(`The pasted JSON is broken: ${(error as Error).message}`);
  }
  const parsed = ClipPlanSchema.safeParse(data);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new PlanError(`The pasted plan does not match the format at ${issue.path.join(".") || "the top level"}: ${issue.message}`);
  }
  return parsed.data;
}

/**
 * Problems the schema cannot express. Empty when the plan can be used.
 * Beat boundaries are not checked here: `normalizeClip` closes the gaps.
 */
export function findPlanProblems(plan: ClipPlan, words: Word[]): string[] {
  const problems: string[] = [];
  const last = words.length - 1;
  if (plan.clips.length === 0) problems.push("The plan has no clips.");
  plan.clips.forEach((clip, n) => {
    const name = `Clip ${n + 1} ("${clip.title}")`;
    if (clip.start_word < 0 || clip.end_word > last || clip.start_word > clip.end_word) {
      problems.push(`${name} uses words ${clip.start_word} to ${clip.end_word}, but the transcript has words 0 to ${last}.`);
      return;
    }
    if (clip.start_word > 0 && !startsClean(words, clip.start_word)) {
      problems.push(`${name} starts in the middle of a sentence, at word ${clip.start_word} ("${words[clip.start_word].text}").`);
    }
    if (clip.end_word < last && !startsClean(words, clip.end_word + 1)) {
      problems.push(`${name} ends in the middle of a sentence, at word ${clip.end_word} ("${words[clip.end_word].text}").`);
    }
    if (clip.beats.length === 0) problems.push(`${name} has no beats.`);
    clip.beats.forEach((beat, b) => {
      const previous = clip.beats[b - 1];
      if (beat.start_word > beat.end_word || beat.start_word < clip.start_word || beat.end_word > clip.end_word) {
        problems.push(`${name}, beat ${b + 1} (words ${beat.start_word} to ${beat.end_word}) is outside the clip.`);
      } else if (previous && beat.start_word <= previous.start_word) {
        problems.push(`${name}, beat ${b + 1} is out of order.`);
      }
    });
  });
  return problems;
}

/** A word can open a clip if the one before ended a sentence, or a clear pause separates them. */
function startsClean(words: Word[], index: number): boolean {
  return endsSentence(words[index - 1].text) || words[index].start - words[index - 1].end > 0.6;
}

/** Makes beats cover the clip exactly, with no gap or overlap, and keeps emphasis inside its beat. */
export function normalizeBeats<B extends Beat>(clip: { start_word: number; end_word: number }, beats: B[]): B[] {
  return beats.map((beat, i) => {
    const start_word = i === 0 ? clip.start_word : beat.start_word;
    const end_word = i === beats.length - 1 ? clip.end_word : beats[i + 1].start_word - 1;
    const seen = new Set<number>();
    const emphasis = beat.emphasis.filter((e) => {
      if (e.word < start_word || e.word > end_word || seen.has(e.word)) return false;
      seen.add(e.word);
      return true;
    });
    return { ...beat, start_word, end_word, emphasis };
  });
}

export function toClips(planned: PlannedClip[]): Clip[] {
  return planned
    .map((clip) => ({
      ...clip,
      id: `clip-${crypto.randomUUID().slice(0, 8)}`,
      total: totalScore(clip.scores),
      level: null,
      beats: normalizeBeats(clip, clip.beats).map((b) => ({ ...b, level: null })),
    }))
    .sort((a, b) => b.total - a.total);
}

/** Things the creator should look at before publishing. */
export function clipWarnings(clip: Clip, words: Word[], settings: Settings, seconds: number): string[] {
  const warnings: string[] = [];
  const [min, max] = TARGETS[settings.target];
  if (clip.context_warning) warnings.push(clip.context_warning);
  if (seconds < min) warnings.push(`Shorter than the ${settings.target} s you asked for.`);
  if (seconds > max * 1.1) warnings.push(`Longer than the ${settings.target} s you asked for.`);
  if (settings.rights === "unknown") warnings.push("You have not said whether you may reuse this video.");
  return warnings;
}
