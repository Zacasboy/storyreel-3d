import { Composition } from "remotion";
import { SAMPLE_STORY } from "@/lib/story/sample";
import { FRAME_HEIGHT, FRAME_WIDTH } from "@/render/scene";
import { EpisodeVideo, type EpisodeProps } from "@/video/EpisodeVideo";
import { buildTimeline, FPS } from "@/video/timeline";

const defaultProps: EpisodeProps = { story: SAMPLE_STORY, manifest: null, episodeNumber: 1, music: null };

export function Root() {
  return (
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
  );
}
