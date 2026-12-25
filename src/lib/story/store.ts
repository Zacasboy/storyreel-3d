import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { StorySchema, type Story } from "./schema";

/**
 * Stories live as JSON files on disk: data/stories/<id>/story.json.
 * Later steps write next to it (voice/, renders/), so one folder holds
 * everything about one story. The folder is git-ignored.
 */
export const DATA_DIR =
  process.env.SDF_DATA_DIR ?? process.env.STORYREEL_DATA_DIR ?? path.join(process.cwd(), "data");
const STORIES_DIR = path.join(DATA_DIR, "stories");

const ID_PATTERN = /^[a-z0-9-]{8,64}$/;

function storyDir(id: string): string {
  if (!ID_PATTERN.test(id)) throw new Error("Invalid story id");
  return path.join(STORIES_DIR, id);
}

export function newStoryId(title: string): string {
  const slug = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `${slug || "story"}-${randomUUID().slice(0, 8)}`;
}

export async function saveStory(story: Story): Promise<Story> {
  const valid = StorySchema.parse(story);
  const dir = storyDir(valid.id);
  await fs.mkdir(dir, { recursive: true });
  const file = path.join(dir, "story.json");
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(valid, null, 2), "utf8");
  await fs.rename(tmp, file);
  return valid;
}

export async function getStory(id: string): Promise<Story | null> {
  try {
    const raw = await fs.readFile(path.join(storyDir(id), "story.json"), "utf8");
    return StorySchema.parse(JSON.parse(raw));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export interface StorySummary {
  id: string;
  title: string;
  logline: string;
  format: Story["format"];
  episodes: number;
  updated_at: string;
}

export async function listStories(): Promise<StorySummary[]> {
  let entries: string[];
  try {
    entries = await fs.readdir(STORIES_DIR);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  const stories = await Promise.all(
    entries.filter((id) => ID_PATTERN.test(id)).map((id) => getStory(id).catch(() => null)),
  );
  return stories
    .filter((s): s is Story => s !== null)
    .map((s) => ({
      id: s.id,
      title: s.title,
      logline: s.logline,
      format: s.format,
      episodes: s.episodes.length,
      updated_at: s.updated_at,
    }))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

export async function deleteStory(id: string): Promise<boolean> {
  const dir = storyDir(id);
  try {
    await fs.access(dir);
  } catch {
    return false;
  }
  await fs.rm(dir, { recursive: true, force: true });
  return true;
}
