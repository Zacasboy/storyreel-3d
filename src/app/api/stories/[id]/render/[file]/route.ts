import path from "node:path";
import { serveFile } from "@/lib/serve-file";
import { DATA_DIR } from "@/lib/story/store";

/** Serves a rendered episode (MP4, with range requests for seeking) or its cover (JPG). */
export async function GET(request: Request, ctx: RouteContext<"/api/stories/[id]/render/[file]">) {
  const { id, file } = await ctx.params;
  if (!/^[a-z0-9-]{8,64}$/.test(id) || !/^episode-\d+\.(mp4|jpg)$/.test(file)) {
    return Response.json({ error: "Not found." }, { status: 404 });
  }
  return serveFile(request, path.join(DATA_DIR, "stories", id, "renders", file));
}
