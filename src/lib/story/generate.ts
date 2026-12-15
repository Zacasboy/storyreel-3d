import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import {
  ACTIONS,
  EMOTIONS,
  GeneratedStorySchema,
  HAIR_STYLES,
  LOCATION_KINDS,
  SHOTS,
  TOP_STYLES,
  type GeneratedStory,
  type StoryFormat,
} from "./schema";
import { findStoryProblems } from "./episodes";

export const STORY_MODEL = process.env.STORY_MODEL ?? "claude-opus-5-5";

// Kept byte-for-byte stable so the prompt cache can reuse it across requests.
const SYSTEM_PROMPT = `You are the head writer of a short-form animated drama channel. The videos are vertical (9:16) reels with simple, expressive 3D cartoon characters, one or two characters on screen at a time, and big burned-in subtitles. Stories are emotional slice-of-life drama: family, love, betrayal, second chances, kids saying the quiet part out loud. Every story opens with a hook in the first line, escalates with clear stakes, and lands on a twist, a payoff or a cliffhanger.

Write in English. Characters, names and plots must be original.

How the renderer works, so write for it:
- Every scene is one location and one shot. Change scene to change location, time of day or framing.
- Characters do not move much: emotion comes from the face (emotion field) and one simple action per line.
- Each line is one subtitle card: one or two short sentences, at most about 20 words. Split longer speeches into several lines.
- Use the narrator sparingly, for time jumps or inner thoughts.
- Use the 'phone_screen' shot for text messages; the text of the line is the message.
- 2 to 6 characters per story. Give each one a distinct look (hair, colours) and a distinct voice note.
- Allowed values: hair_style ${HAIR_STYLES.join(", ")}; top_style ${TOP_STYLES.join(", ")}; location kind ${LOCATION_KINDS.join(", ")}; shot ${SHOTS.join(", ")}; emotion ${EMOTIONS.join(", ")}; action ${ACTIONS.join(", ")}.
- Colours are hex codes. Pick warm, saturated cartoon colours that read well on a phone.
- Every speaker_id and characters_present entry must be a character id (or 'narrator' as a speaker). Every location_id must be a location id. Scene ids are 's1', 's2', ... in order.`;

export interface GenerateOptions {
  prompt: string;
  format: StoryFormat;
  /** Only for series: total length to aim for, in minutes. */
  targetMinutes?: number;
}

export interface GenerateResult {
  story: GeneratedStory;
  usage: { input_tokens: number; output_tokens: number };
  model: string;
}

export class StoryGenerationError extends Error {}

function lengthInstruction({ format, targetMinutes }: GenerateOptions): string {
  if (format === "reel") {
    return "Format: a single reel of 60 to 90 seconds in total, about 150 to 220 spoken words across all lines.";
  }
  const minutes = Math.min(Math.max(targetMinutes ?? 10, 4), 30);
  const words = Math.round(minutes * 150);
  return `Format: a series of about ${minutes} minutes in total, about ${words} spoken words across all lines. It will be cut into 3 to 5 minute episodes at scene boundaries, so put a small hook or cliffhanger at the end of a scene roughly every 3 to 4 minutes.`;
}

export async function generateStory(options: GenerateOptions): Promise<GenerateResult> {
  const client = new Anthropic();

  const messages: Anthropic.Beta.BetaMessageParam[] = [
    {
      role: "user",
      content: `${lengthInstruction(options)}\n\nStory idea from the creator:\n${options.prompt.trim()}`,
    },
  ];

  let totalIn = 0;
  let totalOut = 0;

  // One repair round: if the model references an id that does not exist,
  // show it the problems and ask for a corrected story.
  for (let attempt = 0; attempt < 2; attempt++) {
    const stream = client.beta.messages.stream({
      model: STORY_MODEL,
      max_tokens: 64000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      thinking: { type: "adaptive" },
      cache_control: { type: "ephemeral" },
      system: SYSTEM_PROMPT,
      output_config: { effort: "medium", format: betaZodOutputFormat(GeneratedStorySchema) },
      messages,
    });
    const message = await stream.finalMessage();
    totalIn += message.usage.input_tokens;
    totalOut += message.usage.output_tokens;

    if (message.stop_reason === "refusal") {
      throw new StoryGenerationError(
        "Claude declined to write this story. Rephrase the idea and try again.",
      );
    }
    if (message.stop_reason === "max_tokens") {
      throw new StoryGenerationError("The story was too long to finish. Ask for a shorter length.");
    }
    const story = message.parsed_output;
    if (!story) {
      throw new StoryGenerationError("Claude's answer did not match the story format. Try again.");
    }

    const problems = findStoryProblems(story);
    if (problems.length === 0) {
      return { story, usage: { input_tokens: totalIn, output_tokens: totalOut }, model: message.model };
    }
    if (attempt === 1) {
      throw new StoryGenerationError(`The story has broken references: ${problems.join(" ")}`);
    }
    messages.push(
      { role: "assistant", content: message.content },
      {
        role: "user",
        content: `Fix these problems and return the full corrected story:\n- ${problems.join("\n- ")}`,
      },
    );
  }
  throw new StoryGenerationError("Story generation failed.");
}
