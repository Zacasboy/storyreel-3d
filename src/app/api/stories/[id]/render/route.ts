import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import { DATA_DIR, getStory } from "@/lib/story/store";

function rendersDir(id: string) {
  if (!/^[a-z0-9-]{8,64}$/.test(id)) throw new Error("Invalid story id");
  return path.join(DATA_DIR, "stories", id, "renders");
}

async function readStatus(id: string) {
  try {
    return JSON.parse(await fs.readFile(path.join(rendersDir(id), "status.json"), "utf8"));
  } catch {
    return null;
  }
}

/** Render status and finished files. */
export async function GET(_request: Request, ctx: RouteContext<"/api/stories/[id]/render">) {
  const { id } = await ctx.params;
  const story = await getStory(id).catch(() => null);
  if (!story) return Response.json({ error: "Story not found." }, { status: 404 });
  const files = await fs.readdir(rendersDir(id)).catch(() => [] as string[]);
  return Response.json({
    status: await readStatus(id),
    videos: files.filter((f) => /^episode-\d+\.mp4$/.test(f)).sort(),
  });
}

/**
 * Starts `scripts/render.mjs` in the background for all episodes. The page
 * polls GET for progress. One render per story at a time.
 */
export async function POST(_request: Request, ctx: RouteContext<"/api/stories/[id]/render">) {
  const { id } = await ctx.params;
  const story = await getStory(id).catch(() => null);
  if (!story) return Response.json({ error: "Story not found." }, { status: 404 });
  const status = await readStatus(id);
  const fresh = status && Date.now() - Date.parse(status.started_at) < 60 * 60 * 1000;
  if (status?.state === "rendering" && fresh) {
    return Response.json({ error: "A render is already running for this story." }, { status: 409 });
  }

  await fs.mkdir(rendersDir(id), { recursive: true });
  const log = await fs.open(path.join(rendersDir(id), "render.log"), "w");
  const child = spawn(process.execPath, [path.join(process.cwd(), "scripts", "render.mjs"), id], {
    cwd: process.cwd(),
    detached: true,
    stdio: ["ignore", log.fd, log.fd],
    env: { ...process.env, STORYREEL_DATA_DIR: DATA_DIR },
  });
  child.unref();
  await log.close();
  return Response.json({ started: true }, { status: 202 });
}
