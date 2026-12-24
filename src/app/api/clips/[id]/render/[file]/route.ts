import path from "node:path";
import { projectDir } from "@/lib/clips/store";
import { serveFile } from "@/lib/serve-file";

/** A finished clip: video, cover, subtitles or report. */
export async function GET(request: Request, ctx: RouteContext<"/api/clips/[id]/render/[file]">) {
  const { id, file } = await ctx.params;
  if (!/^[a-z0-9-]{8,64}$/.test(id) || !/^clip-[a-z0-9]+\.(mp4|jpg|srt|vtt|report\.json)$/.test(file)) {
    return Response.json({ error: "Not found." }, { status: 404 });
  }
  return serveFile(request, path.join(projectDir(id), "renders", file));
}
