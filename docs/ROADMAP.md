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
- [x] Phone-screen shot as a 2D overlay; [ ] over-shoulder shot
- [x] Idle motion (breathing, head sway, blinks) and a slow camera push-in; [ ] walk in/out
- [x] Lip sync from the voice loudness envelope (synthetic rhythm when there is no voice yet)
- [x] Remotion composition: 1080x1920, burned-in subtitles in short chunks, "Part N" title, optional `music.mp3`
- [x] Render to MP4 per episode (`npm run render -- <id>` or the Render video button), with a poster JPG
- [ ] First full-size render timing on the owner's Mac

## Clips (v0.2)
- [x] Add a video or audio file; metadata, silences and camera cuts
- [x] Transcribe locally with Whisper, or import SRT, VTT or JSON
- [x] First real Whisper run: 21 s of English speech in 5 s on a cloud machine with the base model; it dropped one repeated "over" and heard "failure" for "failures"
- [ ] Whisper on the owner's Mac, and in Portuguese
- [ ] Correct misheard words in the studio (today: download the SRT, fix it, import it)
- [x] Director: choose, score and storyboard clips with Claude, a chat, or basic rules
- [ ] First real run of the director through the API (needs the owner's key)
- [x] Creativity levels 0 to 5, per project, clip or moment
- [x] 17 illustrated ideas, four looks, animated typography, subtitles
- [x] Live preview, storyboard editing, MP4 render, SRT and VTT, quality report
- [ ] Own photos and B-roll in a beat (`asset_wish` already says what is missing)
- [ ] Cut the speaker out of the background, as in the reference video
- [ ] Follow the face when a horizontal video is cropped
- [ ] SDF's 3D characters inside clips
- [ ] Learn a look from a reference image or video
- [ ] OpenTimelineIO export

## Step 4: Publishing (zero cost)
- [ ] Short cuts (30 to 60 s, 60 to 90 s) from each episode (the clips engine can take a rendered episode)
- [ ] Thumbnail, caption and hashtags per platform
- [ ] Publishing package for native scheduling (TikTok, YouTube Shorts, Instagram)
- [ ] Some posts through the Metricool connector (free plan: 20 posts a month, no API)
- [ ] Royalty-free music picker

## Desktop
- [x] Production launcher (`npm run app`): installs and rebuilds only when needed, loading page, opens the browser
- [x] Mac app with icon (`npm run mac-app`): double click to start, Quit to stop
- [ ] First run on the owner's Mac
