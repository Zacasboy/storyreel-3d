import type { Episode, GeneratedStory, Line, Scene, StoryFormat } from "./schema";

/**
 * Timing model used before real audio exists. Once voicing runs, the real
 * clip lengths replace these estimates.
 * 150 spoken words per minute, plus a beat after each line and each cut.
 */
const WORDS_PER_SECOND = 2.5;
const PAUSE_AFTER_LINE = 0.4;
const PAUSE_AFTER_SCENE = 0.6;

export const EPISODE_MIN_SECONDS = 3 * 60;
export const EPISODE_MAX_SECONDS = 5 * 60;

export function estimateLineSeconds(line: Line): number {
  const words = line.text.trim().split(/\s+/).filter(Boolean).length;
  return words / WORDS_PER_SECOND + PAUSE_AFTER_LINE;
}

export function estimateSceneSeconds(scene: Scene): number {
  return scene.lines.reduce((sum, line) => sum + estimateLineSeconds(line), 0) + PAUSE_AFTER_SCENE;
}

export function estimateTotalSeconds(scenes: Scene[]): number {
  return scenes.reduce((sum, scene) => sum + estimateSceneSeconds(scene), 0);
}

/**
 * Cuts scenes into episodes. A reel is always one episode. A series is cut
 * only at scene boundaries, so no scene is ever split in half.
 *
 * Strategy: pick the episode count n that lets every episode land between
 * 3 and 5 minutes on average, then fill each episode greedily up to
 * total / n, never past 5 minutes. A scene longer than 5 minutes on its own
 * gets its own episode.
 */
export function splitIntoEpisodes(
  scenes: Scene[],
  format: StoryFormat,
  /** Real durations from the voice step; scenes missing here use the estimate. */
  measured?: Map<string, number>,
): Episode[] {
  const secondsOf = (scene: Scene) => measured?.get(scene.id) ?? estimateSceneSeconds(scene);
  const total = scenes.reduce((sum, s) => sum + secondsOf(s), 0);

  if (format === "reel" || total <= EPISODE_MAX_SECONDS) {
    return [
      {
        number: 1,
        title: "Part 1",
        scene_ids: scenes.map((s) => s.id),
        estimated_seconds: round(total),
      },
    ];
  }

  const count = Math.max(1, Math.ceil(total / EPISODE_MAX_SECONDS));
  const target = total / count;

  const episodes: Episode[] = [];
  let current: Scene[] = [];
  let currentSeconds = 0;

  const flush = () => {
    if (current.length === 0) return;
    episodes.push({
      number: episodes.length + 1,
      title: `Part ${episodes.length + 1}`,
      scene_ids: current.map((s) => s.id),
      estimated_seconds: round(currentSeconds),
    });
    current = [];
    currentSeconds = 0;
  };

  for (const scene of scenes) {
    const seconds = secondsOf(scene);
    const wouldOverflow = currentSeconds + seconds > EPISODE_MAX_SECONDS;
    // Close the episode once it reaches its share, as long as it is already
    // a real episode (3 min+), or when adding this scene would pass 5 min.
    const reachedShare = currentSeconds >= target && currentSeconds >= EPISODE_MIN_SECONDS;
    if (current.length > 0 && (wouldOverflow || reachedShare)) flush();
    current.push(scene);
    currentSeconds += seconds;
  }
  flush();

  return episodes;
}

function round(seconds: number): number {
  return Math.round(seconds * 10) / 10;
}

export function formatDuration(seconds: number): string {
  const s = Math.round(seconds);
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return `${m}:${rest.toString().padStart(2, "0")}`;
}

/**
 * Checks the references the model could get wrong: speakers, locations and
 * cast members must exist, and ids must be unique. Returns readable problems
 * (empty when the story is consistent).
 */
export function findStoryProblems(story: GeneratedStory): string[] {
  const problems: string[] = [];
  const characterIds = new Set(story.characters.map((c) => c.id));
  const locationIds = new Set(story.locations.map((l) => l.id));
  const sceneIds = new Set<string>();

  if (story.characters.length !== characterIds.size) problems.push("Two characters share the same id.");
  if (characterIds.has("narrator")) problems.push("A character uses the reserved id 'narrator'.");
  if (story.scenes.length === 0) problems.push("The story has no scenes.");

  for (const scene of story.scenes) {
    if (sceneIds.has(scene.id)) problems.push(`Scene id ${scene.id} is used twice.`);
    sceneIds.add(scene.id);
    if (!locationIds.has(scene.location_id)) {
      problems.push(`Scene ${scene.id} uses unknown location '${scene.location_id}'.`);
    }
    for (const id of scene.characters_present) {
      if (!characterIds.has(id)) problems.push(`Scene ${scene.id} shows unknown character '${id}'.`);
    }
    if (scene.lines.length === 0) problems.push(`Scene ${scene.id} has no lines.`);
    for (const line of scene.lines) {
      if (line.speaker_id !== "narrator" && !characterIds.has(line.speaker_id)) {
        problems.push(`Scene ${scene.id} has a line by unknown speaker '${line.speaker_id}'.`);
      }
    }
  }
  return problems;
}
