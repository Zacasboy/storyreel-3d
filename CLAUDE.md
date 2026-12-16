# StoryReel 3D

Local web app that turns a story idea into 3D animated vertical reels:
script (Claude) → voice (TTS) → animation (Three.js + Remotion) → scheduling (Metricool).
See docs/ARCHITECTURE.md for the pipeline and docs/ROADMAP.md for what is built.

@AGENTS.md

## Commands
- `npm run dev` — run the studio on http://localhost:3000
- `npm test` — unit tests (vitest)
- `npm run typecheck` — generate Next route types and run tsc
- `npm run lint`
- `node scripts/seed-sample.mjs` — add a sample story without an API key
- `npm run render -- <id> [--episode N] [--scale 0.5]` — render episodes to MP4 (Remotion)

## Conventions
- Code, comments and UI copy in English. The owner speaks Portuguese.
- The story JSON in `src/lib/story/schema.ts` is the contract between pipeline steps. Change it deliberately and keep closed enums for anything the renderer must map to an asset.
- Data lives in `data/stories/<id>/` (git-ignored). Each step writes its outputs in that folder.
- Claude API: model `claude-opus-5-5` by default, structured outputs via `betaZodOutputFormat`, server-side refusal fallbacks on.

## Memory
Project memory lives in `.claude/memory/` (index: `.claude/memory/MEMORY.md`). Follow `.claude/rules/memory.md` for when to read and write it.
