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

## Develop

```bash
npm test            # unit tests
npm run typecheck   # route types + tsc
npm run lint
```
