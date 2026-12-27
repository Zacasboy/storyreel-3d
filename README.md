# StoryReel 3D
<img width="1280" height="640" alt="storyreel-3d-readme-banner-1280x640" src="https://github.com/user-attachments/assets/fa6724d6-8750-4fe0-ab5e-51bf860e4e7b" />

Turn a one-line story idea into 3D animated vertical reels for social media:
**script → voice → animation → publishing**, running entirely on a laptop at zero
cost per video.

An LLM application built around **structured outputs**: Claude writes the story
as JSON that always matches a Zod schema, a validator catches what the schema
cannot express, and code (not the model) handles timing, voices and rendering.

```mermaid
flowchart LR
  P[Story idea] --> S1[1. Script<br/>Claude API + Zod]
  S1 --> J[(story.json)]
  J --> S2[2. Voice<br/>Kokoro TTS, local]
  S2 --> A[(WAV clips + timings)]
  J --> S3[3. Animation<br/>Three.js + Remotion]
  A --> S3
  S3 --> V[(episode-N.mp4, 1080x1920)]
  V --> S4[4. Publishing]
```

## What makes it interesting

- **Schema-constrained generation.** Everything the renderer must draw (hair,
  outfit, location, shot, emotion, action) is a closed enum, so the model cannot
  ask for something that cannot be rendered. Responses always parse.
- **Self-repair loop.** `findStoryProblems` checks references the schema cannot
  (speakers, locations, unique ids). If the first draft breaks one, Claude gets
  one repair round with the exact list of problems.
- **LLM for creativity, code for logic.** Episodes are cut in code at scene
  boundaries (3 to 5 minutes each), first from a words-per-minute estimate, then
  from the real audio durations.
- **Free, local pipeline.** Kokoro text-to-speech with automatic voice casting,
  procedural toon-shaded Three.js characters with expressions and lip sync from
  the audio loudness envelope, and Remotion rendering to MP4 with subtitles.

## Status

| Step | State |
|---|---|
| 1. Script (Claude API) | Done |
| 2. Voice (Kokoro) | Done, first full local run pending |
| 3. Animation (Three.js + Remotion) | Mostly done: characters, faces, poses, shots, lip sync, MP4 render |
| 4. Publishing | Planned |

Details in [docs/ROADMAP.md](docs/ROADMAP.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Tech stack

TypeScript · Next.js 16 · React 19 · Anthropic SDK (Claude, structured outputs) ·
Zod · Kokoro TTS · Three.js · Remotion · Vitest

## Run it

Requires Node 22+.

```bash
npm install
cp .env.example .env.local   # then paste your Claude API key
npm run dev                  # http://localhost:3000
```

No key yet? Run `node scripts/seed-sample.mjs` to load a sample story and
explore the studio.

Claude API key: create one at https://platform.claude.com (Settings → API keys).

## Make a video

1. Open a story and press **Record voices** (the first run downloads the
   ~90 MB Kokoro model).
2. Press **Render video**. Each episode lands in
   `data/stories/<id>/renders/episode-N.mp4`.

Or from the terminal:

```bash
npm run render -- <story-id>                 # all episodes, 1080x1920
npm run render -- <story-id> --episode 2     # one episode
npm run render -- <story-id> --scale 0.5     # quick 540x960 preview
```

Drop a `music.mp3` in the story folder to add quiet background music.

## Develop

```bash
npm test            # unit tests
npm run typecheck   # route types + tsc
npm run lint
```
