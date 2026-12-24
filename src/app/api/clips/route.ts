import { MediaError } from "@/lib/clips/media";
import { createProject, listProjects } from "@/lib/clips/store";

export const maxDuration = 1800;

export async function GET() {
  return Response.json({ projects: await listProjects() });
}

/** Uploads a video: the file is the raw request body, its name comes in `?name=`. */
export async function POST(request: Request) {
  const name = new URL(request.url).searchParams.get("name")?.split(/[\\/]/).at(-1) ?? "";
  if (!request.body || !name) return Response.json({ error: "Choose a video file." }, { status: 400 });
  try {
    return Response.json({ project: await createProject(name, request.body) }, { status: 201 });
  } catch (error) {
    if (error instanceof MediaError) return Response.json({ error: error.message }, { status: 400 });
    throw error;
  }
}
