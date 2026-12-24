// Renders a story's episodes to vertical MP4s (1080x1920, 30 fps, H.264 + AAC).
//
// Usage:
//   npm run render -- <story-id>                 all episodes
//   npm run render -- <story-id> --episode 2     one episode
//   options: --concurrency 2   parallel browser tabs (default: half the CPU cores)
//            --gl angle        OpenGL backend: angle (default), swangle (software), egl
//            --scale 0.5       render smaller for a quick preview
//            --browser <path>  use an existing Chrome/Chromium instead of downloading one
//
// Output: data/stories/<id>/renders/episode-<n>.mp4 and episode-<n>.jpg (cover).
// Music: put music.mp3 in the story folder to mix it quietly under the dialogue.
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";

const root = path.resolve(import.meta.dirname, "..");
// Same settings as the studio (SDF_BROWSER, SDF_GL) when run from the terminal.
try {
  process.loadEnvFile(path.join(root, ".env.local"));
} catch {}
// STORYREEL_* names from before the rename still work.
const env = (name) => process.env[`SDF_${name}`] ?? process.env[`STORYREEL_${name}`];
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    episode: { type: "string" },
    concurrency: { type: "string" },
    gl: { type: "string", default: env("GL") ?? "angle" },
    scale: { type: "string", default: "1" },
    browser: { type: "string", default: env("BROWSER") },
  },
});

const storyId = positionals[0];
if (!storyId || !/^[a-z0-9-]{8,64}$/.test(storyId)) {
  console.error("Usage: npm run render -- <story-id> [--episode N]");
  process.exit(1);
}

const dataDir = env("DATA_DIR") ?? path.join(root, "data");
const storyDir = path.join(dataDir, "stories", storyId);
const story = JSON.parse(await readFile(path.join(storyDir, "story.json"), "utf8"));
const manifestFile = path.join(storyDir, "voice", "manifest.json");
const manifest = existsSync(manifestFile) ? JSON.parse(await readFile(manifestFile, "utf8")) : null;
const music = existsSync(path.join(storyDir, "music.mp3")) ? "music.mp3" : null;
if (!manifest) console.warn("No voices recorded yet: rendering silent video with estimated timing.");

const episodes = values.episode ? [Number(values.episode)] : story.episodes.map((e) => e.number);
const concurrency = Number(values.concurrency ?? Math.max(1, Math.floor(os.cpus().length / 2)));
const scale = Number(values.scale);

console.log("Bundling the video project…");
const serveUrl = await bundle({
  entryPoint: path.join(root, "remotion", "index.ts"),
  publicDir: storyDir, // voice/*.wav and music.mp3 become static files
  webpackOverride: (config) => ({
    ...config,
    resolve: { ...config.resolve, alias: { ...(config.resolve?.alias ?? {}), "@": path.join(root, "src") } },
  }),
});

const outDir = path.join(storyDir, "renders");
await mkdir(outDir, { recursive: true });
// Progress file read by the studio while a render runs.
const status = { state: "rendering", episodes, current: null, progress: 0, started_at: new Date().toISOString(), error: null };
const writeStatus = () => writeFile(path.join(outDir, "status.json"), JSON.stringify(status)).catch(() => {});
process.on("uncaughtException", async (error) => {
  status.state = "failed";
  const message = String(error?.message ?? error);
  status.error = /Chrome Headless Shell|remotion\.media/i.test(message)
    ? "Could not download the render browser. Check your internet connection, or set SDF_BROWSER in .env.local to a Chrome or Chromium path."
    : message;
  await writeStatus();
  console.error(error);
  process.exit(1);
});
await writeStatus();
const chromiumOptions = { gl: values.gl };
const browserExecutable = values.browser ?? null;

for (const episodeNumber of episodes) {
  const inputProps = { story, manifest, episodeNumber, music };
  const composition = await selectComposition({ serveUrl, id: "Episode", inputProps, chromiumOptions, browserExecutable });
  const seconds = (composition.durationInFrames / composition.fps).toFixed(1);
  const output = path.join(outDir, `episode-${episodeNumber}.mp4`);
  console.log(`Episode ${episodeNumber}: ${composition.durationInFrames} frames (${seconds} s)`);

  const started = Date.now();
  let lastLog = 0;
  status.current = episodeNumber;
  status.progress = 0;
  await writeStatus();
  await renderMedia({
    composition,
    serveUrl,
    codec: "h264",
    audioCodec: "aac",
    crf: 20,
    scale,
    outputLocation: output,
    inputProps,
    concurrency,
    chromiumOptions,
    browserExecutable,
    onProgress: ({ progress }) => {
      const pct = Math.floor(progress * 100);
      status.progress = progress;
      void writeStatus();
      if (pct >= lastLog + 10 || pct === 100) {
        lastLog = pct;
        console.log(`  ${pct}%`);
      }
    },
  });
  const minutes = ((Date.now() - started) / 60000).toFixed(1);
  console.log(`  saved ${path.relative(root, output)} in ${minutes} min`);

  // Cover image: a frame from the first line of the episode.
  await renderStill({
    composition,
    serveUrl,
    frame: Math.min(20, composition.durationInFrames - 1),
    output: path.join(outDir, `episode-${episodeNumber}.jpg`),
    imageFormat: "jpeg",
    inputProps,
    chromiumOptions,
    browserExecutable,
  });
}
status.state = "done";
status.progress = 1;
await writeStatus();
console.log("Done.");
