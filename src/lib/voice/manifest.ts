/** Voice manifest types, safe to import in the browser and the video bundle. */

export interface LineAudio {
  scene_id: string;
  line_index: number;
  speaker_id: string;
  text: string;
  voice: string;
  file: string; // relative to the story's voice/ folder
  seconds: number;
  /** Mouth opening per frame at `envelope_fps`. */
  envelope: number[];
  hash: string;
}

export interface VoiceManifest {
  engine: string;
  envelope_fps: number;
  created_at: string;
  lines: LineAudio[];
}

/** Pause inserted after each line when clips are laid end to end. */
export const GAP_AFTER_LINE = 0.25;
