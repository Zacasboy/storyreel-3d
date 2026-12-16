# StoryReel 3D

Turn a one-line story idea into 3D animated vertical reels for social media:
**script → voice → animation → scheduling**.

Step 1 (script) works today. See [docs/ROADMAP.md](docs/ROADMAP.md) for the
rest and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how it fits together.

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
