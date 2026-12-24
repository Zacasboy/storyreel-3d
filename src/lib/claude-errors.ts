import Anthropic, { CredentialsError } from "@anthropic-ai/sdk";

/** Turns a Claude API failure into a readable response, or null when it is something else. */
export function claudeErrorResponse(error: unknown): Response | null {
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
  return null;
}
