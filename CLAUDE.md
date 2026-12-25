# S3V7N Digital Frames (SDF)

Local web app with two studios that both end in vertical videos:
- Stories: script (Claude) → voice (TTS) → animation (Three.js + Remotion) → scheduling (Metricool).
- Clips: original video → transcript (Whisper) → director's plan (Claude) → creative edit (Remotion).
The app was called StoryReel 3D; the repository keeps that name.
See docs/ARCHITECTURE.md for the pipeline and docs/ROADMAP.md for what is built.

@AGENTS.md

## Commands
- `npm run dev` — run the studio on http://localhost:3000
- `npm run app` — production launcher (install/build if needed, start, open browser); `npm run mac-app` wraps it in a Mac app
- `npm test` — unit tests (vitest)
- `npm run typecheck` — generate Next route types and run tsc
- `npm run lint`
- `node scripts/seed-sample.mjs` — add a sample story without an API key
- `npm run render -- <id> [--episode N] [--scale 0.5]` — render episodes to MP4 (Remotion)
- `npm run render:clip -- <project-id> [--clip ID | --all] [--level 0-5] [--scale 0.5]` — render clips to MP4

## Conventions
- Code, comments and UI copy in English. The owner speaks Portuguese.
- The story JSON in `src/lib/story/schema.ts` is the contract between pipeline steps. Change it deliberately and keep closed enums for anything the renderer must map to an asset.
- The clip plan in `src/lib/clips/schema.ts` is the same kind of contract for clips. The speaker's words are never rewritten: clips and beats point at transcript words by index.
- Creativity levels are a filter over the plan (`src/lib/clips/levels.ts`), never a reason to ask the model again.
- Data lives in `data/stories/<id>/` and `data/clips/<id>/` (git-ignored). Each step writes its outputs in that folder.
- Claude API: model `claude-opus-5-5` by default, structured outputs via `betaZodOutputFormat`, server-side refusal fallbacks on.

## Memory
Project memory lives in `.claude/memory/` (index: `.claude/memory/MEMORY.md`). Follow `.claude/rules/memory.md` for when to read and write it.
