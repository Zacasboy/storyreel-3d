import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { getProject, projectDir } from "@/lib/clips/store";
import { DATA_DIR } from "@/lib/story/store";

const rendersDir = (id: string) => path.join(projectDir(id), "renders");

async function readStatus(id: string) {
  try {
    return JSON.parse(await fs.readFile(path.join(rendersDir(id), "status.json"), "utf8"));
  } catch {
    return null;
  }
}

/** Render progress, finished files and their quality reports. */
export async function GET(_request: Request, ctx: RouteContext<"/api/clips/[id]/render">) {
  const { id } = await ctx.params;
  if (!(await getProject(id))) return Response.json({ error: "Project not found." }, { status: 404 });
  const files = await fs.readdir(rendersDir(id)).catch(() => [] as string[]);
  const reports: Record<string, unknown> = {};
  for (const file of files.filter((f) => /^clip-[a-z0-9]+\.report\.json$/.test(f))) {
    reports[file.split(".")[0]] = JSON.parse(await fs.readFile(path.join(rendersDir(id), file), "utf8").catch(() => "null"));
  }
  return Response.json({
    status: await readStatus(id),
    videos: files.filter((f) => /^clip-[a-z0-9]+\.mp4$/.test(f)).map((f) => f.replace(".mp4", "")),
    reports,
  });
}

const RenderBody = z.object({ clip: z.string(), draft: z.boolean().default(false) });

/** Starts `scripts/render-clip.mjs` in the background for one clip. */
export async function POST(request: Request, ctx: RouteContext<"/api/clips/[id]/render">) {
  const { id } = await ctx.params;
  const project = await getProject(id);
  if (!project) return Response.json({ error: "Project not found." }, { status: 404 });
  const parsed = RenderBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !project.clips.some((c) => c.id === parsed.data.clip)) {
    return Response.json({ error: "Clip not found." }, { status: 404 });
  }
  const status = await readStatus(id);
  const fresh = status && Date.now() - Date.parse(status.updated_at) < 5 * 60 * 1000;
  if (status?.state === "rendering" && fresh) {
    return Response.json({ error: "A clip is already rendering in this project." }, { status: 409 });
  }

  const { clip, draft } = parsed.data;
  await fs.mkdir(rendersDir(id), { recursive: true });
  // Written here too, so the page sees the render before the script has started.
  await fs.writeFile(
    path.join(rendersDir(id), "status.json"),
    JSON.stringify({ state: "rendering", clip, progress: 0, updated_at: new Date().toISOString(), error: null }),
  );
  const log = await fs.open(path.join(rendersDir(id), "render.log"), "w");
  const args = [path.join(process.cwd(), "scripts", "render-clip.mjs"), id, "--clip", clip, ...(draft ? ["--scale", "0.5"] : [])];
  const child = spawn(process.execPath, args, {
    cwd: process.cwd(),
    detached: true,
    stdio: ["ignore", log.fd, log.fd],
    env: { ...process.env, SDF_DATA_DIR: DATA_DIR },
  });
  child.unref();
  await log.close();
  return Response.json({ started: true }, { status: 202 });
}
