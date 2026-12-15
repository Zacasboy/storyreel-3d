---
name: project-pipeline-plan
description: The agreed 4-step pipeline (script, voice, animation, scheduling) and why each tool was chosen
type: project
---

Agreed plan (2026-12-15), built in this order:
1. Script: Claude API writes the story as structured JSON (cast, sets, scenes, subtitle lines). Long stories are cut in code into 3 to 5 minute episodes at scene boundaries. DONE in v0.1.
2. Voice: ElevenLabs Flash/Turbo (about $0.04 per 1K characters), one English voice per character; word timestamps drive subtitles and mouth movement. Free fallback: Kokoro running locally.
3. Animation: code-generated video with Three.js + Remotion (free for individuals and companies up to 3 people). Procedural cartoon characters from the JSON, 4 to 5 base sets, 1080x1920 MP4 with burned-in subtitles. Original look, inspired by the reference, not a copy.
4. Scheduling: Metricool.

**Why:** Owner asked for the most efficient and cheapest option. AI video generators charge per second; code-rendered 3D costs cents per episode.

**How to apply:** Keep the story JSON (src/lib/story/schema.ts) as the contract between steps; later steps read it and write next to it in data/stories/<id>/.
