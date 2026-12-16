import path from "node:path";
import { splitIntoEpisodes } from "@/lib/story/episodes";
import type { Episode, Story } from "@/lib/story/schema";
import { DATA_DIR } from "@/lib/story/store";
import { GAP_AFTER_LINE, readManifest } from "./synthesize";

export function voiceDir(storyId: string): string {
  if (!/^[a-z0-9-]{8,64}$/.test(storyId)) throw new Error("Invalid story id");
  return path.join(DATA_DIR, "stories", storyId, "voice");
}

/**
 * Episodes cut with real clip lengths for every scene whose lines are all
 * voiced with their current text; other scenes fall back to the estimate.
 */
export async function episodesWithVoice(story: Story): Promise<Episode[]> {
  const manifest = await readManifest(voiceDir(story.id));
  if (!manifest) return splitIntoEpisodes(story.scenes, story.format);
  const measured = new Map<string, number>();
  for (const scene of story.scenes) {
    let total = 0;
    let complete = true;
    scene.lines.forEach((line, i) => {
      const clip = manifest.lines.find((l) => l.scene_id === scene.id && l.line_index === i && l.text === line.text);
      if (clip) total += clip.seconds + GAP_AFTER_LINE;
      else complete = false;
    });
    if (complete) measured.set(scene.id, total);
  }
  return splitIntoEpisodes(story.scenes, story.format, measured);
}
