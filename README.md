![StoryReel 3D: from structured narratives to animated video](docs/assets/hero.png)

An AI-assisted pipeline for structured storytelling, synthetic voice generation and programmatic 3D video rendering. A one-line idea becomes a typed script, a cast of voices and a vertical episode with animated characters and subtitles.

**Status:** working prototype, run locally by one person. Script, voice and video rendering are implemented; publishing is planned.

![Four scenes rendered by the pipeline, with subtitles, expressions and lip sync](docs/assets/preview.gif)

Real output from the bundled sample story. [Watch the 16-second episode with sound](docs/assets/sample-episode.mp4), shown here at half resolution.

## Overview

Short animated drama is slow to make by hand, and AI video generators usually charge per second and give little control over the result. StoryReel 3D takes another route: a language model writes the story as data, and ordinary code turns that data into sound and pictures.

That split is the main idea of the project. Claude makes the creative choices. TypeScript decides timing, voices, camera and motion, so the same story and voice clips always produce the same edit.

## Product preview

![Scene cards in the studio, each with its location, shot and first line](docs/assets/studio.jpg)

The studio is a local web app for writing a story, editing its lines, changing the voices and rendering the video. Scene cards are live 3D previews.

## Engineering highlights

| Problem | Approach |
| --- | --- |
| A model can invent things the renderer does not know | Visual fields are closed Zod enums: hair, outfit, location, shot, emotion and action |
| A valid shape can still contain broken references | Code checks speakers, locations and ids, then allows one repair round |
| Estimated timing drifts from real speech | Measured clip lengths replace the estimate and episodes are cut again |
| Voicing everything after a small edit is wasteful | Each clip is hashed by text, voice and speed; unchanged clips are reused |
| Mouths must follow the voice | A 30 fps loudness envelope from each clip drives the mouth opening |

## Architecture

![Architecture: Claude writes story.json after a reference check; voice, timeline and 3D scenes read it; Remotion renders the MP4](docs/assets/architecture.svg)

The app has no database, queue or login, because it serves one person on one computer. Each story is a folder on disk. More detail in [Architecture](docs/ARCHITECTURE.md) and [Design decisions](docs/DECISIONS.md).

### Structured AI generation

[`generate.ts`](src/lib/story/generate.ts) sends the idea to Claude with an output format built from the [Zod schema](src/lib/story/schema.ts). The result holds the characters, locations, scenes and lines, plus a caption for the post.

A reel is 60 to 90 seconds. A longer series is cut into episodes of 3 to 5 minutes by [code, not by the model](src/lib/story/episodes.ts), and only between scenes.

### Validation and repair

```mermaid
flowchart TD
  A[Claude response] --> B{Matches the schema?}
  B -- no --> E[Clear error for the user]
  B -- yes --> C{References valid?}
  C -- yes --> S[Save story.json]
  C -- "no, first time" --> R[Send the problems back once]
  R --> A
  C -- "no, second time" --> E
```

Structured output makes a usable response much more likely, but does not guarantee one. Refusals, answers cut off by the token limit and unparsed output are handled as errors.

### Voice and media

[Kokoro](src/lib/voice/kokoro.ts) runs on the CPU and writes one WAV file per line. Voices are [cast automatically](src/lib/voice/voices.ts) from gender, accent, age and the casting note, and can be changed in the studio. The model, about 90 MB, is downloaded on first use.

### 3D composition

[Characters](src/render/character.ts) are built in Three.js from the story data, with no imported models. Toon shading and dark outlines give the flat cartoon look. [Faces](src/render/face.ts) are drawn on a canvas and wrapped onto the head, with ten emotions, blinking and tears.

### Video rendering

[Remotion](src/video/EpisodeVideo.tsx) renders the scene frame by frame, adds subtitles in short chunks and mixes the voices with optional music. The output is a 1080 × 1920 MP4 at 30 fps, plus a cover image.

## Technology by responsibility

| Layer | Technology | Why it is here |
| --- | --- | --- |
| Application | Next.js 16, React 19, TypeScript | One codebase for the studio and its local API |
| Language model | Anthropic SDK, Claude | Writes the story as structured output |
| Contract | Zod | One schema for the model output and the TypeScript types |
| Voice | Kokoro through `kokoro-js` | Local speech with no cost per clip |
| Graphics | Three.js | Procedural characters and sets |
| Video | Remotion | React components rendered to exact frames |
| Quality | Vitest, ESLint, TypeScript | Logic tests and static checks |

## Implementation status

| Part | State |
| --- | --- |
| Script generation, reference check, one repair round | Implemented |
| Local voices, casting, clip reuse | Implemented |
| Episode cutting and frame-exact timeline | Implemented and unit tested |
| Expressions, lip sync, subtitles, MP4 export | Implemented |
| Sets | Partial: ten colour palettes; indoor sets share one room layout |
| Actions and shots | Partial: `sit`, `walk_in` and `walk_out` have no animation yet; `wide` uses the two-character framing |
| Characters on screen | Two at most per scene |
| Publishing package and short cuts | Planned, no code yet |

The full list is in the [roadmap](docs/ROADMAP.md).

### Cost

Voice and rendering run locally and have no fee per video. Writing a script calls the Claude API, which is paid by usage. The bundled sample needs no API key.

## Getting started

Requires Node.js 22.18 or later.

```bash
npm install
node scripts/seed-sample.mjs   # optional: sample story, no API key needed
npm run dev                    # http://localhost:3000
```

To write your own stories, copy `.env.example` to `.env.local` and add a [Claude API key](https://platform.claude.com).

In the studio, open a story, press **Record voices**, then **Render video**. You can also render from the terminal:

```bash
npm run render -- <story-id>                 # every episode, 1080 × 1920
npm run render -- <story-id> --episode 2     # one episode
npm run render -- <story-id> --scale 0.5     # quick 540 × 960 preview
```

Files are saved in `data/stories/<story-id>/renders/`. Add a `music.mp3` to the story folder for quiet background music. The first render downloads a headless browser; set `STORYREEL_BROWSER` to use one you already have.

## Testing

```bash
npm test            # 17 unit tests
npm run typecheck
npm run lint
```

The tests cover episode cutting, reference checks, voice casting, clip reuse, audio helpers and the video timeline. Claude calls, the repair round and the final pixels are not covered by automated tests.

---

Built by [Zacarias Barros dos Santos](https://github.com/Zacasboy) · [LinkedIn](https://linkedin.com/in/zacarias-barros-dos-santos-950980308)
