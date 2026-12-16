---
name: project-pipeline-plan
description: The agreed 4-step pipeline (script, voice, animation, scheduling) and why each tool was chosen
type: project
---

Agreed plan (2026-12-15), built in this order:
1. Script: Claude API writes the story as structured JSON (cast, sets, scenes, subtitle lines). Long stories are cut in code into 3 to 5 minute episodes at scene boundaries. DONE in v0.1.
2. Voice: Kokoro-82M locally via kokoro-js (free, Apache 2.0), one voice per character; per-line clip lengths drive subtitles and a loudness envelope drives the mouth. Built 2026-12-16. ElevenLabs dropped: its free plan forbids commercial use.
3. Animation: code-generated video with Three.js + Remotion (free for individuals and companies up to 3 people). Procedural cartoon characters from the JSON, 4 to 5 base sets, 1080x1920 MP4 with burned-in subtitles. Original look, inspired by the reference, not a copy. MP4 render built 2026-12-16 (npm run render or the studio button); owner is testing voices and render on the Intel Mac.
4. Publishing (next): short cuts, thumbnail, per-platform captions, native scheduling, Metricool connector for some posts.

On 2026-12-16 the owner compared this with a zero-budget plan (Blender/Grease Pencil/OpenToonz + Python) and chose to keep the Three.js engine. Adopted from that plan: Kokoro, short cuts (30-60 s, 60-90 s) plus thumbnail per master, native platform scheduling, royalty-free music/SFX, quality checks before publishing. Not adopted: ComfyUI, Runway/Pika, DaVinci, a Python rewrite.

**Why:** Owner asked for the most efficient and cheapest option. AI video generators charge per second; code-rendered 3D costs cents per episode.

**How to apply:** Keep the story JSON (src/lib/story/schema.ts) as the contract between steps; later steps read it and write next to it in data/stories/<id>/.
