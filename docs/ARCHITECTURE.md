# Architecture

S3V7N Digital Frames (SDF) is a single Next.js app that runs on the creator's own computer.
One person uses it, so there is no auth, no database server and no queue:
the API routes call external services directly and keep everything on disk.
Rendering 3D video is CPU heavy, and running it locally keeps it free.

```mermaid
flowchart LR
  UI[Studio UI<br/>Next.js page] -->|POST /api/stories| S1[1. Script<br/>Claude API]
  S1 --> JSON[(data/stories/&lt;id&gt;/story.json)]
  JSON --> S2[2. Voice<br/>ElevenLabs or Kokoro]
  S2 --> AUDIO[(voice/*.mp3 + timings.json)]
  JSON --> S3[3. Animation<br/>Remotion + Three.js]
  AUDIO --> S3
  S3 --> MP4[(renders/episode-N.mp4)]
  MP4 --> S4[4. Scheduling<br/>Metricool]
```

## The story JSON is the contract

`src/lib/story/schema.ts` defines it with Zod. Claude fills it through
structured outputs, so the response always parses. Anything the renderer has
to turn into an asset (hair style, outfit, location kind, shot, emotion,
action) is a closed enum, so the model cannot ask for something that cannot
be drawn. Free text is used only for names, dialogue and casting notes.

Claude writes scenes; episodes are cut afterwards in code
(`src/lib/story/episodes.ts`), only at scene boundaries, targeting 3 to 5
minutes each, from an estimate of 150 spoken words per minute. When voicing
runs, real clip lengths replace the estimate.

`findStoryProblems` checks the references the schema cannot express
(speakers, locations, cast members, unique ids). If Claude's first draft
breaks one, it gets one repair round with the list of problems.

## API

| Method | Path | Does |
| --- | --- | --- |
| GET | `/api/stories` | List saved stories (summaries) |
| POST | `/api/stories` | `{ prompt, format: "reel" \| "series", targetMinutes? }` → writes and saves a story (201) |
| GET | `/api/stories/:id` | Full story |
| PUT | `/api/stories/:id` | Partial update of the written fields; episodes are re-cut |
| DELETE | `/api/stories/:id` | Delete the story folder |
| GET | `/api/stories/:id/voice` | Voice manifest (clips, durations, mouth envelopes) or null |
| POST | `/api/stories/:id/voice` | Voice every line with Kokoro; reuses unchanged clips; saves the cast and re-cuts episodes |
| GET | `/api/stories/:id/voice/:file` | One WAV clip |
| GET | `/api/stories/:id/render` | Render status (`renders/status.json`) and finished `episode-N.mp4` files |
| POST | `/api/stories/:id/render` | Start `scripts/render.mjs` in the background for every episode (202; 409 if one is running) |
| GET | `/api/stories/:id/render/:file` | An episode MP4 (range requests) or its poster JPG |

Errors are `{ error: string }` with 400 (bad input), 404, 422 (Claude
declined or broke the format), 429 (rate limited), 500 (missing API key),
502 (other Claude API errors).

## Storage

`data/stories/<id>/story.json`, written atomically (temp file + rename).
Story ids are validated against `^[a-z0-9-]{8,64}$` before touching the
disk, so a request cannot reach outside the data folder. Later steps add
`voice/` and `renders/` next to it.

## Video render

`src/video/timeline.ts` turns a story, an episode number and the voice
manifest into timed clips and subtitle chunks. `src/video/EpisodeVideo.tsx`
is the Remotion composition: it keeps one WebGL renderer, builds each scene
once with `composeScene`, and sets expression, mouth, blink and pose per
frame. `scripts/render.mjs` bundles it with the story folder as `public/`,
so the WAV clips and an optional `music.mp3` are static files, and writes
`renders/episode-N.mp4` (H.264, AAC) and `episode-N.jpg`. Remotion downloads
its own headless Chrome on the first render; `SDF_BROWSER` points it at
an installed one instead.

## Clips engine

Turns an original video into vertical clips whose pictures follow the meaning of the speech.

```mermaid
flowchart LR
  V[Original video] -->|POST /api/clips| P[(data/clips/&lt;id&gt;/<br/>source, project.json)]
  P --> W[Whisper, local<br/>or SRT / VTT import]
  W --> T[(transcript.json<br/>every word timed)]
  P --> A[(analysis.json<br/>silences, camera cuts)]
  T --> D[Director<br/>Claude, a chat, or basic rules]
  A --> D
  D --> C[(clips and beats<br/>in project.json)]
  C --> L[Creativity level 0 to 5]
  L --> R[Preview and render<br/>Remotion]
  R --> M[(renders/ mp4, jpg,<br/>srt, vtt, report.json)]
```

- **Words are never rewritten.** The plan (`src/lib/clips/schema.ts`) refers to
  transcript words by index. On-screen text can only come from the speech.
- **Clips hold whole sentences.** `findPlanProblems` rejects a clip that starts
  or ends mid-sentence or leaves the transcript; Claude gets one repair round.
  `normalizeBeats` makes beats cover the clip with no gaps.
- **Three ways to direct**, same format: Claude through the API; a prompt to
  paste in any chat, whose JSON answer is pasted back (no API key); or
  `basic.ts`, keyword rules that need no AI and do not understand meaning.
- **Levels are a filter.** The plan is always written at full richness and
  `applyLevel` decides how much is shown, per project, clip or beat.
- **Long speech** is cut at quiet moments in windows of up to 28 s before Whisper hears it (`speechWindows`). The library's own overlapping windows lost repeated phrases.
- **Pauses.** Silence measured in the audio is trimmed between words, unless the
  beat has `hold_pause_after`. `buildClipTimeline` keeps sound, words and beats aligned.
- **Motifs** (`src/clips/Motif.tsx`) are drawn in code and move on the frames
  where stressed words are spoken: three "overs", three misses.
- **Scores** use the weights in `plan.ts`. They are editorial opinion.
- **The original is only read.** Rendering copies the needed seconds to `work/`
  and deletes them afterwards. FFmpeg comes with Remotion; nothing to install.

| Method | Path | Does |
| --- | --- | --- |
| GET, POST | `/api/clips` | List projects; upload a video as the raw body, with `?name=` |
| GET, PATCH, DELETE | `/api/clips/:id` | Project, transcript and signals; edit settings and beats; delete |
| GET | `/api/clips/:id/source` | The original video (range requests) |
| GET, POST, PUT | `/api/clips/:id/transcript` | Download as SRT or VTT; transcribe with Whisper; import SRT, VTT or JSON |
| GET, POST | `/api/clips/:id/plan` | The prompt to paste in a chat; plan with `claude`, `pasted` or `basic` |
| GET, POST | `/api/clips/:id/render` | Status, files and reports; render one clip |
| GET | `/api/clips/:id/render/:file` | MP4, JPG, SRT, VTT or report |

## Costs (December 2026 prices)

- Script: Claude Opus 5.5 at $4 / $20 per million tokens. A reel is a few
  thousand output tokens (a few cents); a 20 minute series is roughly $0.50.
  Set `STORY_MODEL=claude-sonnet-5-5` to halve that.
- Voice: Kokoro-82M (Apache 2.0) runs locally on the CPU through kokoro-js,
  free and allowed for commercial use. The ~90 MB model downloads from
  Hugging Face on first use. ElevenLabs' free plan forbids commercial use,
  so it is not used.
- Animation: Remotion is free for individuals and companies of up to 3 people.
- Scheduling: Metricool free plan, 20 posts per month, no API.
