import { createReadStream, promises as fs } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";

const TYPES: Record<string, string> = {
  ".mp4": "video/mp4",
  ".m4v": "video/mp4",
  ".mov": "video/quicktime",
  ".mkv": "video/x-matroska",
  ".webm": "video/webm",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".wav": "audio/wav",
  ".jpg": "image/jpeg",
  ".srt": "text/plain; charset=utf-8",
  ".vtt": "text/vtt; charset=utf-8",
  ".json": "application/json",
};

/** Streams a local file, with range requests so players can seek. The caller validates the path. */
export async function serveFile(request: Request, full: string): Promise<Response> {
  const stat = await fs.stat(full).catch(() => null);
  if (!stat?.isFile()) return Response.json({ error: "Not found." }, { status: 404 });
  const headers: Record<string, string> = {
    "content-type": TYPES[path.extname(full).toLowerCase()] ?? "application/octet-stream",
    "accept-ranges": "bytes",
  };

  const range = request.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (range && (range[1] || range[2])) {
    // "bytes=-500" asks for the last 500 bytes.
    const start = range[1] ? Number(range[1]) : Math.max(0, stat.size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), stat.size - 1) : stat.size - 1;
    if (start > end) {
      return new Response(null, { status: 416, headers: { "content-range": `bytes */${stat.size}` } });
    }
    return new Response(Readable.toWeb(createReadStream(full, { start, end })) as ReadableStream, {
      status: 206,
      headers: { ...headers, "content-length": String(end - start + 1), "content-range": `bytes ${start}-${end}/${stat.size}` },
    });
  }
  return new Response(Readable.toWeb(createReadStream(full)) as ReadableStream, {
    headers: { ...headers, "content-length": String(stat.size) },
  });
}
