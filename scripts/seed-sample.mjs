// Writes a hand-made sample story so the studio can be tried without a Claude API key.
// Usage: node scripts/seed-sample.mjs   (Node 22.18+ runs the TypeScript import directly)
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { SAMPLE_STORY } from "../src/lib/story/sample.ts";

const now = new Date().toISOString();
const story = { ...SAMPLE_STORY, created_at: now, updated_at: now };
const dir = path.join(process.env.SDF_DATA_DIR ?? process.env.STORYREEL_DATA_DIR ?? "data", "stories", story.id);
await mkdir(dir, { recursive: true });
await writeFile(path.join(dir, "story.json"), JSON.stringify(story, null, 2));
console.log(`Sample story written to ${dir}`);
