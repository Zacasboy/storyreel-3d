import { z } from "zod";
import { claudeErrorResponse } from "@/lib/claude-errors";
import { basicPlan } from "@/lib/clips/basic";
import { directWithClaude, pastablePrompt, type DirectorInput } from "@/lib/clips/director";
import { cachedAnalysis } from "@/lib/clips/media";
import { findPlanProblems, parsePastedPlan, PlanError, toClips } from "@/lib/clips/plan";
import type { ClipPlan, ClipProject } from "@/lib/clips/schema";
import { getProject, getTranscript, projectDir, saveProject } from "@/lib/clips/store";

export const maxDuration = 900;

async function load(id: string): Promise<{ project: ClipProject; input: DirectorInput } | Response> {
  const project = await getProject(id);
  if (!project) return Response.json({ error: "Project not found." }, { status: 404 });
  const transcript = await getTranscript(id);
  if (!transcript) return Response.json({ error: "Transcribe the video first." }, { status: 409 });
  const analysis = await cachedAnalysis(projectDir(id), project.source);
  return { project, input: { transcript, settings: project.settings, analysis, seconds: project.source.seconds } };
}

/** The director's job as text, to paste in any chat assistant. */
export async function GET(_request: Request, ctx: RouteContext<"/api/clips/[id]/plan">) {
  const loaded = await load((await ctx.params).id);
  if (loaded instanceof Response) return loaded;
  return Response.json({ prompt: pastablePrompt(loaded.input) });
}

const PlanBody = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("claude") }),
  z.object({ mode: z.literal("basic") }),
  z.object({ mode: z.literal("pasted"), text: z.string() }),
]);

/** Chooses clips and writes their storyboards. Replaces the current ones. */
export async function POST(request: Request, ctx: RouteContext<"/api/clips/[id]/plan">) {
  const { id } = await ctx.params;
  const parsed = PlanBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request." }, { status: 400 });
  const loaded = await load(id);
  if (loaded instanceof Response) return loaded;
  const { input } = loaded;
  const body = parsed.data;

  try {
    let plan: ClipPlan;
    if (body.mode === "claude") plan = (await directWithClaude(input)).plan;
    else if (body.mode === "basic") plan = basicPlan(input.transcript, input.settings);
    else {
      plan = parsePastedPlan(body.text);
      const problems = findPlanProblems(plan, input.transcript.words);
      if (problems.length) throw new PlanError(`The pasted plan has mistakes: ${problems.join(" ")}`);
    }
    // Read again: settings may have changed while Claude was working.
    const project = (await getProject(id)) ?? loaded.project;
    const saved = await saveProject({ ...project, summary: plan.summary, plan_source: body.mode, clips: toClips(plan.clips) });
    return Response.json({ project: saved });
  } catch (error) {
    if (error instanceof PlanError) return Response.json({ error: error.message }, { status: 422 });
    const response = claudeErrorResponse(error);
    if (response) return response;
    throw error;
  }
}
