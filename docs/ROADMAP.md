# Roadmap

## Step 1: Script (done, v0.1)
- [x] Prompt → structured story JSON with cast, sets, scenes and subtitle lines
- [x] Single reel (60 to 90 s) or series cut into 3 to 5 minute episodes
- [x] Studio UI: write, browse, edit lines, delete
- [x] Unit tests for episode cutting and reference checks

## Step 2: Voice (Kokoro, free and local)
- [x] Automatic voice casting per character (gender, accent, age, casting note), editable in the studio
- [x] One WAV per line in `voice/`, with a manifest of real durations and a 30 fps loudness envelope for the mouth
- [x] Unchanged lines are reused, so editing one line re-voices only that line
- [x] Episodes re-cut with real durations
- [x] Play a scene or a single line in the studio
- [ ] First real run on the owner's Mac (the cloud session cannot reach Hugging Face to download the model)

## Step 3: Animation
- [x] Procedural cartoon character in Three.js built from the character JSON (outlined, toon-shaded) — `src/render/`
- [x] Painted face with expressions per emotion (lids, brows, mouth, tears, blush); mouth opening ready for lip sync
- [x] Basic poses per action (shrug, wave, point, arms crossed, hug, look away)
- [x] Living-room style set with time-of-day lighting; palettes for the other location kinds
- [x] Shots: close-up, medium, two-shot (render lab at `/lab?scene=s1`, 3D previews in the studio)
- [ ] Dedicated props per location kind (kitchen counter, bed, studio desk, street houses)
- [ ] Phone-screen shot rendered in 3D, over-shoulder shot
- [ ] Idle motion (breathing, blinks), walk in/out
- [ ] Remotion composition: 1080x1920, burned-in subtitles, render to MP4 per episode

## Step 4: Scheduling
- [ ] Export MP4 + caption + hashtags per episode
- [ ] Schedule through the Metricool connector (free plan has no API)
