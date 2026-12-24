import path from "node:path";
import { getProject, projectDir } from "@/lib/clips/store";
import { serveFile } from "@/lib/serve-file";

/** The original video, for the preview player. */
export async function GET(request: Request, ctx: RouteContext<"/api/clips/[id]/source">) {
  const { id } = await ctx.params;
  const project = await getProject(id);
  if (!project) return Response.json({ error: "Project not found." }, { status: 404 });
  return serveFile(request, path.join(projectDir(id), project.source.file));
}
