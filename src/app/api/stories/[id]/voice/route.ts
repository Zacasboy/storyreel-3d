import { getStory, saveStory } from "@/lib/story/store";
import { kokoroEngine } from "@/lib/voice/kokoro";
import { episodesWithVoice, voiceDir } from "@/lib/voice/store";
import { readManifest, synthesizeStory } from "@/lib/voice/synthesize";

// The first run downloads the model; a long series has hundreds of lines.
export const maxDuration = 1800;

export async function GET(_request: Request, ctx: RouteContext<"/api/stories/[id]/voice">) {
  const { id } = await ctx.params;
  const story = await getStory(id).catch(() => null);
  if (!story) return Response.json({ error: "Story not found." }, { status: 404 });
  return Response.json({ manifest: await readManifest(voiceDir(id)) });
}

/** Voices every line with Kokoro, reusing clips whose text and voice did not change. */
export async function POST(_request: Request, ctx: RouteContext<"/api/stories/[id]/voice">) {
  const { id } = await ctx.params;
  const story = await getStory(id).catch(() => null);
  if (!story) return Response.json({ error: "Story not found." }, { status: 404 });

  try {
    const started = Date.now();
    const { manifest, cast, generated, reused } = await synthesizeStory(story, voiceDir(id), kokoroEngine);
    const withCast = { ...story, voice_cast: cast };
    const saved = await saveStory({
      ...withCast,
      episodes: await episodesWithVoice(withCast),
      updated_at: new Date().toISOString(),
    });
    console.info(`[voice] ${id}: ${generated} new, ${reused} reused clips in ${Date.now() - started} ms`);
    return Response.json({ story: saved, manifest, generated, reused });
  } catch (error) {
    console.error("[voice] failed", error);
    const offline = /fetch failed|ENOTFOUND|ECONNREFUSED|ETIMEDOUT/.test(String((error as Error)?.cause ?? error));
    return Response.json(
      {
        error: offline
          ? "Could not download the voice model from Hugging Face. Check the internet connection and try again; after the first download it works offline."
          : `Voice generation failed: ${(error as Error).message}`,
      },
      { status: 502 },
    );
  }
}
