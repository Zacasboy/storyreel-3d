import { promises as fs } from "node:fs";
import path from "node:path";
import { voiceDir } from "@/lib/voice/store";

/** Serves one voice clip. Only plain clip names are accepted. */
export async function GET(_request: Request, ctx: RouteContext<"/api/stories/[id]/voice/[file]">) {
  const { id, file } = await ctx.params;
  if (!/^[a-z0-9_-]+\.wav$/i.test(file)) return Response.json({ error: "Not found." }, { status: 404 });
  try {
    const data = await fs.readFile(path.join(voiceDir(id), file));
    return new Response(new Uint8Array(data), {
      headers: { "content-type": "audio/wav", "cache-control": "private, max-age=31536000, immutable" },
    });
  } catch {
    return Response.json({ error: "Not found." }, { status: 404 });
  }
}
