import path from "node:path";
import { speechSamples } from "@/lib/clips/media";
import type { ClipProject, Transcript } from "@/lib/clips/schema";
import { getProject, getTranscript, projectDir, saveProject, saveTranscript } from "@/lib/clips/store";
import { parseTranscript, toCues, toSrt, toVtt, TranscriptError } from "@/lib/clips/transcript";
import { transcribe } from "@/lib/clips/whisper";

// An hour of speech can take a long while on a laptop.
export const maxDuration = 7200;

const missing = () => Response.json({ error: "Project not found." }, { status: 404 });

/** The transcript as a subtitle file: `?format=srt` or `?format=vtt`. */
export async function GET(request: Request, ctx: RouteContext<"/api/clips/[id]/transcript">) {
  const { id } = await ctx.params;
  const project = await getProject(id);
  const transcript = project && (await getTranscript(id));
  if (!transcript) return Response.json({ error: "No transcript yet." }, { status: 404 });
  const vtt = new URL(request.url).searchParams.get("format") === "vtt";
  const cues = toCues(transcript.words);
  return new Response(vtt ? toVtt(cues) : toSrt(cues), {
    headers: {
      "content-type": vtt ? "text/vtt; charset=utf-8" : "text/plain; charset=utf-8",
      "content-disposition": `attachment; filename="${id}.${vtt ? "vtt" : "srt"}"`,
    },
  });
}

/** Transcribes with Whisper. */
export async function POST(_request: Request, ctx: RouteContext<"/api/clips/[id]/transcript">) {
  const { id } = await ctx.params;
  const project = await getProject(id);
  if (!project) return missing();
  if (!project.source.has_audio) {
    return Response.json({ error: "This video has no sound to transcribe. Import subtitles instead." }, { status: 400 });
  }
  try {
    const started = Date.now();
    const samples = await speechSamples(path.join(projectDir(id), project.source.file));
    const transcript = await transcribe(samples, project.settings.language);
    if (transcript.words.length === 0) {
      return Response.json({ error: "No speech was recognised. Check the language, or import subtitles." }, { status: 422 });
    }
    console.info(`[clips] ${id}: ${transcript.words.length} words by ${transcript.backend} in ${Math.round((Date.now() - started) / 1000)} s`);
    return await store(project, transcript);
  } catch (error) {
    console.error("[clips] transcription failed", error);
    const text = `${(error as Error)?.message} ${String((error as Error)?.cause ?? "")}`;
    const offline = /fetch failed|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|403|Forbidden/i.test(text);
    return Response.json(
      {
        error: offline
          ? "Could not download the speech model from Hugging Face. Check the internet connection and try again, or import an SRT or VTT file. After the first download it works offline."
          : `Transcription failed: ${(error as Error).message}`,
      },
      { status: 502 },
    );
  }
}

/** Imports SRT, VTT or JSON, sent as the raw body. */
export async function PUT(request: Request, ctx: RouteContext<"/api/clips/[id]/transcript">) {
  const { id } = await ctx.params;
  const project = await getProject(id);
  if (!project) return missing();
  try {
    const transcript = parseTranscript(await request.text(), project.settings.language);
    if (transcript.words[0].start >= project.source.seconds) {
      return Response.json({ error: "These subtitles start after the video ends. Is it the right file?" }, { status: 400 });
    }
    return await store(project, transcript);
  } catch (error) {
    if (error instanceof TranscriptError) return Response.json({ error: error.message }, { status: 400 });
    throw error;
  }
}

/** A new transcript renumbers the words, so earlier clips no longer apply. */
async function store(project: ClipProject, transcript: Transcript) {
  // Words past the end of the file cannot be shown or heard.
  const words = transcript.words
    .filter((w) => w.start < project.source.seconds)
    .map((w) => ({ ...w, end: Math.min(w.end, project.source.seconds) }));
  const saved = { ...transcript, words };
  await saveTranscript(project.id, saved);
  return Response.json({ project: await saveProject({ ...project, clips: [], summary: "", plan_source: null }), transcript: saved });
}
