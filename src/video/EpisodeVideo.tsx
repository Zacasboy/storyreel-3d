import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { AbsoluteFill, Html5Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import type { Story } from "@/lib/story/schema";
import type { VoiceManifest } from "@/lib/voice/manifest";
import { composeScene, FRAME_HEIGHT, FRAME_WIDTH, type ComposedScene } from "@/render/scene";
import { buildTimeline, frameState, mouthAt, type Timeline } from "./timeline";

export interface EpisodeProps extends Record<string, unknown> {
  story: Story;
  manifest: VoiceManifest | null;
  episodeNumber: number;
  /** File in the story folder to play quietly under the dialogue, if any. */
  music: string | null;
}

/** Blink for 4 frames roughly every 3.5 s, offset per character. */
function blinking(characterId: string, frame: number): boolean {
  const offset = [...characterId].reduce((h, c) => h * 31 + c.charCodeAt(0), 7) % 97;
  return (frame + offset) % 105 < 4;
}

export function EpisodeVideo({ story, manifest, episodeNumber, music }: EpisodeProps) {
  const frame = useCurrentFrame();
  const timeline: Timeline = useMemo(() => buildTimeline(story, episodeNumber, manifest), [story, episodeNumber, manifest]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const scenesRef = useRef(new Map<string, { composed: ComposedScene; baseFov: number }>());
  const state = frameState(timeline, frame);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !state) return;
    if (!rendererRef.current) {
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
      renderer.setPixelRatio(1);
      renderer.setSize(FRAME_WIDTH, FRAME_HEIGHT, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      rendererRef.current = renderer;
    }

    let entry = scenesRef.current.get(state.scene.scene.id);
    if (!entry) {
      const composed = composeScene(story, state.scene.scene);
      entry = { composed, baseFov: composed.camera.fov };
      scenesRef.current.set(state.scene.scene.id, entry);
    }
    const { composed, baseFov } = entry;
    const t = frame / timeline.fps;
    const current = state.line;

    for (const [id, rig] of composed.rigs) {
      const isSpeaker = current?.line.speaker_id === id;
      const emotion = isSpeaker ? current!.line.emotion : "neutral";
      const mouth = isSpeaker && state.speaking ? mouthAt(state.speaking, frame) : 0;
      rig.setExpression(emotion, mouth, blinking(id, frame));
      rig.setPose(isSpeaker ? current!.line.action : "none");
      rig.animate(t);
    }

    // Slow push-in across the scene.
    composed.camera.fov = baseFov * (1 - 0.06 * state.sceneProgress);
    composed.camera.updateProjectionMatrix();
    rendererRef.current.render(composed.scene, composed.camera);
  });

  const phoneLines =
    state?.scene.scene.shot === "phone_screen" ? state.scene.lines.filter((l) => frame >= l.start) : [];
  const partTitle = story.episodes.length > 1 && frame < 45 ? `Part ${episodeNumber}` : null;

  return (
    <AbsoluteFill style={{ backgroundColor: "#1c1f3b" }}>
      <canvas ref={canvasRef} width={FRAME_WIDTH} height={FRAME_HEIGHT} style={{ width: "100%", height: "100%" }} />

      {phoneLines.length > 0 && <Phone lines={phoneLines.map((l) => l.line.text)} title={phoneTitle(story, state!.scene.scene.lines[0]?.speaker_id)} />}

      {state?.chunk && <p style={subtitleStyle}>{state.chunk.text}</p>}

      {partTitle && <p style={partStyle}>{partTitle}</p>}

      {timeline.scenes.flatMap((s) =>
        s.lines
          .filter((l) => l.clip)
          .map((l) => (
            <Sequence key={`${s.scene.id}-${l.index}`} from={l.start} durationInFrames={l.end - l.start} layout="none">
              <Html5Audio src={staticFile(`voice/${l.clip!.file}`)} />
            </Sequence>
          )),
      )}
      {music && <Html5Audio src={staticFile(music)} volume={0.08} loop />}
    </AbsoluteFill>
  );
}

function phoneTitle(story: Story, speakerId: string | undefined): string {
  return story.characters.find((c) => c.id === speakerId)?.name ?? "Messages";
}

function Phone({ lines, title }: { lines: string[]; title: string }) {
  return (
    <div style={phoneStyle}>
      <div style={phoneHeader}>
        <span style={avatarStyle}>{title[0]}</span>
        {title}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 24, padding: 28 }}>
        {lines.map((text, i) => (
          <div key={i} style={i % 2 === 0 ? bubbleIn : bubbleOut}>
            {text}
          </div>
        ))}
      </div>
    </div>
  );
}

const subtitleStyle: React.CSSProperties = {
  position: "absolute",
  left: 70,
  right: 70,
  bottom: 380,
  margin: 0,
  textAlign: "center",
  fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif',
  fontWeight: 800,
  fontSize: 64,
  lineHeight: 1.2,
  color: "#ffffff",
  WebkitTextStroke: "7px #111",
  paintOrder: "stroke fill",
  textShadow: "0 4px 10px rgba(0,0,0,0.45)",
};

const partStyle: React.CSSProperties = {
  ...subtitleStyle,
  top: 220,
  bottom: "auto",
  fontSize: 96,
};

const phoneStyle: React.CSSProperties = {
  position: "absolute",
  left: 230,
  right: 230,
  top: 120,
  bottom: 560,
  background: "#f4f1f6",
  borderRadius: 48,
  border: "10px solid #14121f",
  overflow: "hidden",
  fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif',
};

const phoneHeader: React.CSSProperties = {
  background: "#c76f97",
  color: "#fff",
  fontSize: 34,
  fontWeight: 700,
  padding: "22px 24px",
  display: "flex",
  alignItems: "center",
  gap: 16,
};

const avatarStyle: React.CSSProperties = {
  width: 52,
  height: 52,
  borderRadius: "50%",
  background: "#fff",
  color: "#c76f97",
  display: "grid",
  placeItems: "center",
};

const bubbleIn: React.CSSProperties = {
  alignSelf: "flex-start",
  maxWidth: "80%",
  background: "#ffffff",
  color: "#222",
  fontSize: 32,
  lineHeight: 1.3,
  padding: "16px 20px",
  borderRadius: 20,
  boxShadow: "0 2px 4px rgba(0,0,0,0.08)",
};

const bubbleOut: React.CSSProperties = { ...bubbleIn, alignSelf: "flex-end", background: "#c76f97", color: "#fff" };
