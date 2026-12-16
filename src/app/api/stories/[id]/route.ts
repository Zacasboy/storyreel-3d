import { z } from "zod";
import { findStoryProblems } from "@/lib/story/episodes";
import { GeneratedStorySchema, VoiceSettingSchema } from "@/lib/story/schema";
import { episodesWithVoice } from "@/lib/voice/store";
import { deleteStory, getStory, saveStory } from "@/lib/story/store";

export async function GET(_request: Request, ctx: RouteContext<"/api/stories/[id]">) {
  const { id } = await ctx.params;
  const story = await getStory(id).catch(() => null);
  if (!story) return Response.json({ error: "Story not found." }, { status: 404 });
  return Response.json({ story });
}

/** Saves edits to the script. Episodes are re-cut from the edited scenes. */
const UpdateStoryBody = GeneratedStorySchema.extend({ voice_cast: z.record(z.string(), VoiceSettingSchema) })
  .partial()
  .strict();

export async function PUT(request: Request, ctx: RouteContext<"/api/stories/[id]">) {
  const { id } = await ctx.params;
  const story = await getStory(id).catch(() => null);
  if (!story) return Response.json({ error: "Story not found." }, { status: 404 });

  const parsed = UpdateStoryBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: z.prettifyError(parsed.error) }, { status: 400 });
  }

  const merged = { ...story, ...parsed.data };
  const problems = findStoryProblems(merged);
  if (problems.length > 0) return Response.json({ error: problems.join(" ") }, { status: 400 });

  const saved = await saveStory({
    ...merged,
    episodes: await episodesWithVoice(merged),
    updated_at: new Date().toISOString(),
  });
  return Response.json({ story: saved });
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/stories/[id]">) {
  const { id } = await ctx.params;
  const deleted = await deleteStory(id).catch(() => false);
  if (!deleted) return Response.json({ error: "Story not found." }, { status: 404 });
  return new Response(null, { status: 204 });
}
