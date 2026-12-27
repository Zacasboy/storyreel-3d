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
- [x] First real run with the Kokoro model (sample story, Linux, 2026-12-27)
- [ ] Same run on macOS

## Step 3: Animation
- [x] Procedural cartoon character in Three.js built from the character JSON (outlined, toon-shaded) — `src/render/`
- [x] Painted face with expressions per emotion (lids, brows, mouth, tears, blush); mouth opening ready for lip sync
- [x] Basic poses per action (shrug, wave, point, arms crossed, hug, look away)
- [x] Living-room style set with time-of-day lighting; palettes for the other location kinds
- [x] Shots: close-up, medium, two-shot (render lab at `/lab?scene=s1`, 3D previews in the studio)
- [ ] Dedicated props per location kind (kitchen counter, bed, studio desk, street houses)
- [x] Phone-screen shot as a 2D overlay; [ ] over-shoulder shot
- [x] Idle motion (breathing, head sway, blinks) and a slow camera push-in; [ ] walk in/out
- [x] Lip sync from the voice loudness envelope (synthetic rhythm when there is no voice yet)
- [x] Remotion composition: 1080x1920, burned-in subtitles in short chunks, "Part N" title, optional `music.mp3`
- [x] Render to MP4 per episode (`npm run render -- <id>` or the Render video button), with a poster JPG
- [x] Sample episode rendered end to end with voices at 540x960 (Linux, 2026-12-27)
- [ ] Full-size render timing on macOS

## Step 4: Publishing (zero cost)
- [ ] Short cuts (30 to 60 s, 60 to 90 s) from each episode
- [ ] Thumbnail, caption and hashtags per platform
- [ ] Publishing package for native scheduling (TikTok, YouTube Shorts, Instagram)
- [ ] Optional scheduling through a Metricool connector
- [ ] Royalty-free music picker
