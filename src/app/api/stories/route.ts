import { z } from "zod";
import Anthropic, { CredentialsError } from "@anthropic-ai/sdk";
import { generateStory, StoryGenerationError } from "@/lib/story/generate";
import { splitIntoEpisodes } from "@/lib/story/episodes";
import { StoryFormatSchema, type Story } from "@/lib/story/schema";
import { listStories, newStoryId, saveStory } from "@/lib/story/store";

// A long series can take a few minutes to write.
export const maxDuration = 600;

const CreateStoryBody = z.object({
  prompt: z.string().trim().min(10, "Describe the story in at least a sentence.").max(4000),
  format: StoryFormatSchema,
  targetMinutes: z.number().min(4).max(30).optional(),
});

export async function GET() {
  return Response.json({ stories: await listStories() });
}

export async function POST(request: Request) {
  const parsed = CreateStoryBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  }
  const { prompt, format, targetMinutes } = parsed.data;

  try {
    const { story: generated, usage, model } = await generateStory({ prompt, format, targetMinutes });
    const now = new Date().toISOString();
    const story: Story = {
      ...generated,
      id: newStoryId(generated.title),
      prompt,
      format,
      created_at: now,
      updated_at: now,
      episodes: splitIntoEpisodes(generated.scenes, format),
    };
    await saveStory(story);
    console.info(`[story] ${story.id} written by ${model}: ${usage.input_tokens} in / ${usage.output_tokens} out tokens`);
    return Response.json({ story }, { status: 201 });
  } catch (error) {
    if (error instanceof StoryGenerationError) {
      return Response.json({ error: error.message }, { status: 422 });
    }
    if (error instanceof CredentialsError || error instanceof Anthropic.AuthenticationError) {
      return Response.json(
        { error: "The Claude API key is missing or invalid. Set ANTHROPIC_API_KEY in .env.local, or run `ant auth login`." },
        { status: 500 },
      );
    }
    if (error instanceof Anthropic.RateLimitError) {
      return Response.json({ error: "Claude is rate limited right now. Wait a minute and try again." }, { status: 429 });
    }
    if (error instanceof Anthropic.APIError) {
      return Response.json({ error: `Claude API error: ${error.message}` }, { status: 502 });
    }
    throw error;
  }
}
