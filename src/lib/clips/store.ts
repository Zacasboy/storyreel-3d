import { createHash, randomUUID } from "node:crypto";
import { createWriteStream, promises as fs } from "node:fs";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { DATA_DIR } from "@/lib/story/store";
import { MediaError, probe } from "./media";
import { DEFAULT_SETTINGS, ProjectSchema, TranscriptSchema, type ClipProject, type Transcript } from "./schema";

/**
 * Clip projects live in data/clips/<id>/: the untouched original
 * (source.<ext>), project.json, transcript.json, analysis.json and renders/.
 */
const CLIPS_DIR = path.join(DATA_DIR, "clips");
const ID_PATTERN = /^[a-z0-9-]{8,64}$/;
export const SOURCE_TYPES = [".mp4", ".mov", ".m4v", ".mkv", ".webm", ".mp3", ".m4a", ".wav"];

export function projectDir(id: string): string {
  if (!ID_PATTERN.test(id)) throw new Error("Invalid project id");
  return path.join(CLIPS_DIR, id);
}

async function writeJson(file: string, data: unknown) {
  const tmp = `${file}.${randomUUID().slice(0, 8)}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), "utf8");
  await fs.rename(tmp, file);
}

export async function saveProject(project: ClipProject): Promise<ClipProject> {
  const valid = ProjectSchema.parse({ ...project, updated_at: new Date().toISOString() });
  await writeJson(path.join(projectDir(valid.id), "project.json"), valid);
  return valid;
}

async function readJson<T>(file: string, parse: (data: unknown) => T): Promise<T | null> {
  try {
    return parse(JSON.parse(await fs.readFile(file, "utf8")));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

/** Null when the id is malformed or unknown. */
export async function getProject(id: string): Promise<ClipProject | null> {
  if (!ID_PATTERN.test(id)) return null;
  return readJson(path.join(projectDir(id), "project.json"), (d) => ProjectSchema.parse(d));
}

export function getTranscript(id: string): Promise<Transcript | null> {
  return readJson(path.join(projectDir(id), "transcript.json"), (d) => TranscriptSchema.parse(d));
}

export function saveTranscript(id: string, transcript: Transcript): Promise<void> {
  return writeJson(path.join(projectDir(id), "transcript.json"), transcript);
}

/** Copies an upload to a new project while hashing it, then checks that it is really media. */
export async function createProject(name: string, body: ReadableStream<Uint8Array>): Promise<ClipProject> {
  const extension = path.extname(name).toLowerCase();
  if (!SOURCE_TYPES.includes(extension)) {
    throw new MediaError(`Use one of these file types: ${SOURCE_TYPES.map((t) => t.slice(1).toUpperCase()).join(", ")}.`);
  }
  const title = path.basename(name, path.extname(name)).slice(0, 120) || "Untitled video";
  const slug = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40)
    .replace(/-$/, "");
  const id = `${slug || "video"}-${randomUUID().slice(0, 8)}`;
  const dir = projectDir(id);
  await fs.mkdir(dir, { recursive: true });

  try {
    const file = `source${extension}`;
    const hash = createHash("sha256");
    let bytes = 0;
    const measure = new Transform({
      transform(chunk: Buffer, _encoding, done) {
        hash.update(chunk);
        bytes += chunk.length;
        done(null, chunk);
      },
    });
    await pipeline(Readable.fromWeb(body as import("node:stream/web").ReadableStream), measure, createWriteStream(path.join(dir, file)));
    const media = await probe(path.join(dir, file));
    const now = new Date().toISOString();
    return await saveProject({
      id,
      title,
      created_at: now,
      updated_at: now,
      source: { file, original_name: name, sha256: hash.digest("hex"), bytes, ...media },
      settings: DEFAULT_SETTINGS,
      summary: "",
      plan_source: null,
      clips: [],
    });
  } catch (error) {
    await fs.rm(dir, { recursive: true, force: true });
    throw error;
  }
}

export interface ProjectSummary {
  id: string;
  title: string;
  seconds: number;
  clips: number;
  updated_at: string;
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const entries = await fs.readdir(CLIPS_DIR).catch(() => [] as string[]);
  const projects = await Promise.all(entries.map((id) => getProject(id).catch(() => null)));
  return projects
    .filter((p): p is ClipProject => p !== null)
    .map((p) => ({ id: p.id, title: p.title, seconds: p.source.seconds, clips: p.clips.length, updated_at: p.updated_at }))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

export async function deleteProject(id: string): Promise<void> {
  await fs.rm(projectDir(id), { recursive: true, force: true });
}
