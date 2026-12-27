# Design decisions

Why the main parts of StoryReel 3D work the way they do. Current behaviour is described in [ARCHITECTURE.md](ARCHITECTURE.md).

## 1. The story is data, not text

**Decision.** Claude returns a story that follows a Zod schema, and every later step reads `story.json`.

**Why.** Voice, timing and graphics can be developed and tested without calling a model. A creator can also edit one line without generating the story again.

**Trade-off.** The schema limits what a story can ask for. A new visual idea needs a new enum value and code to draw it.

## 2. Render 3D with code instead of an AI video service

**Decision.** Three.js draws the characters and Remotion exports the frames.

**Why.** There is no fee per second of video, characters stay the same between scenes, and any frame can be reproduced.

**Trade-off.** The style is simple, and every pose and set has to be built.

## 3. Generate voices locally with Kokoro

**Decision.** Kokoro-82M runs on the CPU. ElevenLabs was considered and dropped.

**Why.** Kokoro is under the Apache 2.0 licence, which allows commercial use, and has no cost per clip. When this was decided, the free ElevenLabs plan did not allow commercial use.

**Trade-off.** There are no child voices, so children get the lightest adult voice at a slightly higher speed.

## 4. One repair round, then stop

**Decision.** If the first story has broken references, Claude receives the list of problems once. A second failure becomes an error.

**Why.** Cost and waiting time stay bounded, and a broken story never reaches the renderer.

## 5. Files on disk instead of a database

**Decision.** Each story is a folder with its script, clips and renders.

**Why.** One person uses the app on one computer. Folders are easy to inspect, copy and delete.

**Trade-off.** Multi-user or hosted use would need a different storage layer.
