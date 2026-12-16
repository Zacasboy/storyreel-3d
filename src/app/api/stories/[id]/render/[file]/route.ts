import { createReadStream, promises as fs } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { DATA_DIR } from "@/lib/story/store";

/** Serves a rendered episode (MP4, with range requests for seeking) or its cover (JPG). */
export async function GET(request: Request, ctx: RouteContext<"/api/stories/[id]/render/[file]">) {
  const { id, file } = await ctx.params;
  if (!/^[a-z0-9-]{8,64}$/.test(id) || !/^episode-\d+\.(mp4|jpg)$/.test(file)) {
    return Response.json({ error: "Not found." }, { status: 404 });
  }
  const full = path.join(DATA_DIR, "stories", id, "renders", file);
  const stat = await fs.stat(full).catch(() => null);
  if (!stat) return Response.json({ error: "Not found." }, { status: 404 });
  const type = file.endsWith(".mp4") ? "video/mp4" : "image/jpeg";

  const range = request.headers.get("range")?.match(/bytes=(\d*)-(\d*)/);
  if (range && type === "video/mp4") {
    const start = range[1] ? Number(range[1]) : 0;
    const end = range[2] ? Math.min(Number(range[2]), stat.size - 1) : stat.size - 1;
    const stream = Readable.toWeb(createReadStream(full, { start, end })) as ReadableStream;
    return new Response(stream, {
      status: 206,
      headers: {
        "content-type": type,
        "content-length": String(end - start + 1),
        "content-range": `bytes ${start}-${end}/${stat.size}`,
        "accept-ranges": "bytes",
      },
    });
  }
  const stream = Readable.toWeb(createReadStream(full)) as ReadableStream;
  return new Response(stream, {
    headers: { "content-type": type, "content-length": String(stat.size), "accept-ranges": "bytes" },
  });
}
