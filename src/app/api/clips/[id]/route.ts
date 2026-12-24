import { z } from "zod";
import { cachedAnalysis } from "@/lib/clips/media";
import { normalizeBeats } from "@/lib/clips/plan";
import { ClipSchema, SettingsSchema } from "@/lib/clips/schema";
import { deleteProject, getProject, getTranscript, projectDir, saveProject } from "@/lib/clips/store";

const missing = () => Response.json({ error: "Project not found." }, { status: 404 });

export async function GET(_request: Request, ctx: RouteContext<"/api/clips/[id]">) {
  const { id } = await ctx.params;
  const project = await getProject(id);
  if (!project) return missing();
  const transcript = await getTranscript(id);
  // Only needed once there are words to line up with it.
  const analysis = transcript ? await cachedAnalysis(projectDir(id), project.source) : null;
  return Response.json({ project, transcript, analysis });
}

const PatchBody = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  settings: SettingsSchema.partial().optional(),
  /** The full clip list, edited or with clips removed. */
  clips: z.array(ClipSchema).optional(),
});

export async function PATCH(request: Request, ctx: RouteContext<"/api/clips/[id]">) {
  const { id } = await ctx.params;
  const project = await getProject(id);
  if (!project) return missing();
  const parsed = PatchBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  const { title, settings, clips } = parsed.data;

  if (clips) {
    const known = new Map(project.clips.map((c) => [c.id, c]));
    for (const clip of clips) {
      const saved = known.get(clip.id);
      // The studio edits how a clip looks, never which words it holds.
      if (!saved || saved.start_word !== clip.start_word || saved.end_word !== clip.end_word || clip.beats.length === 0) {
        return Response.json({ error: "The clip list does not match this project." }, { status: 400 });
      }
      const ordered = clip.beats.every(
        (b, i) => b.start_word <= b.end_word && b.start_word >= clip.start_word && b.end_word <= clip.end_word && (i === 0 || b.start_word > clip.beats[i - 1].start_word),
      );
      if (!ordered) return Response.json({ error: "The beats are out of order." }, { status: 400 });
    }
  }
  const saved = await saveProject({
    ...project,
    title: title ?? project.title,
    settings: { ...project.settings, ...settings },
    clips: clips?.map((c) => ({ ...c, beats: normalizeBeats(c, c.beats) })) ?? project.clips,
  });
  return Response.json({ project: saved });
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/clips/[id]">) {
  const { id } = await ctx.params;
  if (!(await getProject(id))) return missing();
  await deleteProject(id);
  return Response.json({ deleted: true });
}
