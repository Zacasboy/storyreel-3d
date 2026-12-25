# S3V7N Digital Frames (SDF)

A video studio that runs entirely on a laptop, with two ways in:

- **Stories:** a one-line idea becomes 3D animated vertical reels
  (script → voice → animation → publishing).
- **Clips:** an original video becomes short creative edits. SDF finds the
  moments that stand on their own and draws pictures that say the same thing as
  the words, without changing a single one.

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

- **An editor that reads for meaning.** For clips, Claude plans each beat from
  the transcript: "he lost hundreds of games" turns the lights out, three
  "overs" are three missed shots. On-screen text is only ever a pointer to
  spoken words, so the model cannot misquote the speaker.

## Status

| Step | State |
|---|---|
| 1. Script (Claude API) | Done |
| 2. Voice (Kokoro) | Done, first full local run pending |
| 3. Animation (Three.js + Remotion) | Mostly done: characters, faces, poses, shots, lip sync, MP4 render |
| 4. Publishing | Planned |
| Clips (Whisper + Claude + Remotion) | First version; the Claude director still needs a first real run |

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

## Open it like an app (Mac)

```bash
npm run mac-app
```

This creates **S3V7N Digital Frames** in `~/Applications`. Open it from
Launchpad or drag it to the Dock: it starts the studio and opens it in your
browser, and quitting the app (Cmd+Q or the Dock) stops it. Clicking the Dock
icon opens the studio again.

Each launch installs packages and rebuilds only when something changed, so
after a `git pull` the next launch takes a few minutes and later ones open in
seconds. A loading page shows what it is doing. The log is in
`~/Library/Logs/S3V7N Digital Frames.log`. Run `npm run mac-app` again if you
move the project folder.

On other systems, `npm run app` does the same from a terminal.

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

## Make clips from a video

1. Open **Clips** and add a video. Pick the spoken language and clip length.
2. Press **Transcribe** (the first run downloads the Whisper model), or import an SRT or VTT file.
3. Press **Direct with Claude**. Without an API key, use **Use a chat instead** or **Basic rules**.
4. Watch the preview, change any picture, then **Render video**.

```bash
npm run render:clip -- <project-id> --all              # every clip
npm run render:clip -- <project-id> --level 5 --scale 0.5
```

Only publish videos you have the right to reuse. Editing does not grant that right.

## Develop

```bash
npm test            # unit tests
npm run typecheck   # route types + tsc
npm run lint
```
