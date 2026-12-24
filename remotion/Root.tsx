import { Composition } from "remotion";
import { CLIP_HEIGHT, CLIP_WIDTH, ClipVideo, clipTimeline, type ClipVideoProps } from "@/clips/ClipVideo";
import { DEFAULT_SETTINGS } from "@/lib/clips/schema";
import { SAMPLE_STORY } from "@/lib/story/sample";
import { FRAME_HEIGHT, FRAME_WIDTH } from "@/render/scene";
import { EpisodeVideo, type EpisodeProps } from "@/video/EpisodeVideo";
import { buildTimeline, FPS } from "@/video/timeline";

const defaultProps: EpisodeProps = { story: SAMPLE_STORY, manifest: null, episodeNumber: 1, music: null };

/** Placeholder: the real clip always comes in as input props. */
const defaultClip: ClipVideoProps = {
  clip: {
    id: "clip-empty",
    title: "",
    topic: "",
    start_word: 0,
    end_word: 0,
    scores: { clarity: 0, standalone: 0, educational: 0, retention: 0, opening: 0, visual: 0 },
    total: 0,
    reason: "",
    context_warning: null,
    caption: "",
    hashtags: [],
    level: null,
    beats: [],
  },
  settings: DEFAULT_SETTINGS,
  words: [{ text: "", start: 0, end: 1 }],
  firstWord: 0,
  silences: [],
  source: { seconds: 1, width: 0, height: 0, has_video: false, has_audio: false },
  videoUrl: null,
  audioUrl: null,
  mediaStart: 0,
};

export function Root() {
  return (
    <>
      <Composition
        id="Episode"
        component={EpisodeVideo}
        width={FRAME_WIDTH}
        height={FRAME_HEIGHT}
        fps={FPS}
        durationInFrames={1}
        defaultProps={defaultProps}
        calculateMetadata={({ props }) => ({
          durationInFrames: buildTimeline(props.story, props.episodeNumber, props.manifest).durationInFrames,
        })}
      />
      <Composition
        id="Clip"
        component={ClipVideo}
        width={CLIP_WIDTH}
        height={CLIP_HEIGHT}
        fps={FPS}
        durationInFrames={1}
        defaultProps={defaultClip}
        calculateMetadata={({ props }) => {
          const { durationInFrames, cues, trimmed, pieces } = clipTimeline(props);
          // Handed back to scripts/render-clip.mjs for the subtitle files and the report.
          return { durationInFrames, props: { ...props, summary: { cues, trimmed, pieces } } };
        }}
      />
    </>
  );
}
