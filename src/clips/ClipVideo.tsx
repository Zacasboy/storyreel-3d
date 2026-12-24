import "@fontsource-variable/inter";
import { useEffect, useMemo, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, Easing, Freeze, Html5Audio, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import type { Analysis, Clip, Settings, Word } from "@/lib/clips/schema";
import { buildClipTimeline, FPS, type ClipTimeline, type Piece, type TimedBeat, type TimedWord } from "@/lib/clips/timeline";
import { Motif } from "./Motif";
import { FONT, STYLES, tonesFor, type Tones } from "./style";

export const CLIP_WIDTH = 1080;
export const CLIP_HEIGHT = 1920;

export interface ClipVideoProps extends Record<string, unknown> {
  clip: Clip;
  settings: Settings;
  words: Word[];
  /** Transcript index of words[0]. */
  firstWord: number;
  silences: Analysis["silences"];
  source: { seconds: number; width: number; height: number; has_video: boolean; has_audio: boolean };
  /** A URL, or "static:<file>" for a file next to the render. `mediaStart` is the second of the original where they begin. */
  videoUrl: string | null;
  audioUrl: string | null;
  mediaStart: number;
}

export const clipTimeline = (p: ClipVideoProps): ClipTimeline =>
  buildClipTimeline({ clip: p.clip, settings: p.settings, words: p.words, firstWord: p.firstWord, silences: p.silences, sourceSeconds: p.source.seconds });

const resolve = (url: string) => (url.startsWith("static:") ? staticFile(url.slice(7)) : url);

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
/** Frames a new beat takes to cover the previous one. */
const ENTER = { cut: 0, slide: 9, fade: 9, circle_wipe: 11 } as const;

export function ClipVideo(props: ClipVideoProps) {
  const { clip, settings, words, firstWord, silences, source, audioUrl, mediaStart } = props;
  const timeline = useMemo(
    () => buildClipTimeline({ clip, settings, words, firstWord, silences, sourceSeconds: source.seconds }),
    [clip, settings, words, firstWord, silences, source.seconds],
  );
  useFont();

  return (
    <AbsoluteFill style={{ backgroundColor: STYLES[settings.style].ink, fontFamily: FONT }}>
      {timeline.beats.map((beat, i) => {
        // Stay underneath while the next beat comes in.
        const next = timeline.beats[i + 1];
        const linger = next ? ENTER[next.look.transition] : 0;
        return (
          <Sequence key={`${clip.beats[i].start_word}`} from={beat.from} durationInFrames={beat.frames + linger}>
            <BeatView beat={beat} pieces={timeline.pieces} props={props} last={!next} />
          </Sequence>
        );
      })}
      {audioUrl &&
        timeline.pieces.map((piece) => (
          <Sequence key={piece.from} from={piece.from} durationInFrames={piece.frames} layout="none">
            <Html5Audio
              src={resolve(audioUrl)}
              trimBefore={Math.max(0, Math.round((piece.source - mediaStart) * FPS))}
              // Two-frame fades hide the joins.
              volume={(f) => interpolate(f, [0, 2, Math.max(3, piece.frames - 2), Math.max(4, piece.frames)], [0, 1, 1, 0], clamp)}
            />
          </Sequence>
        ))}
    </AbsoluteFill>
  );
}

function useFont() {
  const [handle] = useState(() => delayRender("Loading the clip font"));
  useEffect(() => {
    const sample = "Aãéçőß";
    Promise.all([document.fonts.load(`300 80px ${FONT}`, sample), document.fonts.load(`800 80px ${FONT}`, sample)])
      .catch(() => undefined)
      .finally(() => continueRender(handle));
  }, [handle]);
}

function BeatView({ beat, pieces, props, last }: { beat: TimedBeat; pieces: Piece[]; props: ClipVideoProps; last: boolean }) {
  const frame = useCurrentFrame();
  const { look } = beat;
  const { settings, clip } = props;
  const typography = look.text === "typography";
  const footage = props.videoUrl ? look.footage : "hidden";
  const palette = STYLES[settings.style];
  // Footage behind the words is dark, so the words turn light.
  const tones = tonesFor(palette, typography && footage === "full" ? "ink" : look.background);
  const motif = props.videoUrl || look.motif !== "photos" ? look.motif : "none";
  const drawn = !["none", "slice", "cross_out", "photos", "lights_out"].includes(motif);

  const stressed = beat.words.filter((w) => w.weight !== "normal");
  const hits = (stressed.length ? stressed : beat.words.slice(0, 1)).map((w) => w.from - beat.from);
  const position = motif === "multiply" ? "middle" : look.text_position;
  const empty = footage === "hidden" && !drawn && motif !== "photos";
  const cy = position === "bottom" ? 700 : 1210;

  const progress = Math.min(1, frame / Math.max(1, beat.frames));
  const zoom = look.camera === "push_in" ? 1 + 0.07 * progress : look.camera === "pull_out" ? 1.07 - 0.07 * progress : 1;

  const video = <Footage pieces={pieces} beat={beat} props={props} />;
  const mono: React.CSSProperties = typography ? { filter: "grayscale(1) contrast(1.12)" } : {};

  return (
    <AbsoluteFill style={enterStyle(look.transition, frame)}>
      <AbsoluteFill style={{ backgroundColor: tones.page, overflow: "hidden" }}>
        <AbsoluteFill style={{ transform: `scale(${zoom})` }}>
          {footage === "full" && (
            <AbsoluteFill style={mono}>
              {video}
              {typography && <AbsoluteFill style={{ background: shade(position, drawn) }} />}
              {motif === "lights_out" && <AbsoluteFill style={{ backgroundColor: "#000", opacity: interpolate(frame, [hits[0], hits.at(-1)! + 10], [0, 0.5], clamp) }} />}
            </AbsoluteFill>
          )}
          {look.ghost_word && <Ghost words={beat.words} tones={tones} frame={frame} y={cy - 330} />}
          {(footage === "circle" || footage === "framed") && motif !== "photos" && (
            <Print shape={footage} small={drawn} cy={empty ? 960 : cy} tones={tones} frame={frame}>
              <AbsoluteFill style={mono}>{video}</AbsoluteFill>
            </Print>
          )}
          {motif === "photos" && <Photos cy={cy} tones={tones} frame={frame} props={props} pieces={pieces} beat={beat} />}
          <Motif motif={motif} object={look.object} frame={frame} frames={beat.frames} hits={hits} cy={cy} tones={tones} />
        </AbsoluteFill>
        {typography && look.background === "paper" && footage !== "full" && motif !== "multiply" && <Masthead tones={tones} left={settings.credit} right={clip.topic} />}
      </AbsoluteFill>
      {typography && <Type beat={beat} frame={frame} tones={tones} position={empty ? "middle" : position} roomy={empty} motif={motif} last={last} />}
      {(look.text === "subtitles" || look.text === "highlighted") && <Subtitles beat={beat} frame={frame} accent={look.text === "highlighted" ? palette.accent : null} />}
      {settings.credit && !(typography && look.background === "paper" && footage !== "full") && (
        <p style={{ position: "absolute", bottom: 60, left: 0, right: 0, margin: 0, textAlign: "center", fontSize: 24, fontWeight: 400, color: "#fff", opacity: 0.75, textShadow: "0 1px 6px #000" }}>
          {settings.credit}
        </p>
      )}
    </AbsoluteFill>
  );
}

function enterStyle(transition: keyof typeof ENTER, frame: number): React.CSSProperties {
  const length = ENTER[transition];
  if (length === 0 || frame >= length) return {};
  const t = Easing.inOut(Easing.cubic)(Math.max(0, frame / length));
  if (transition === "slide") return { transform: `translateX(${(1 - t) * 100}%)`, filter: `blur(${(1 - t) * 14}px)` };
  if (transition === "fade") return { opacity: t };
  return { clipPath: `circle(${t * 112}% at 50% 62%)` };
}

/** Darkens the footage where the words sit. */
function shade(position: "top" | "middle" | "bottom", busy: boolean): string {
  const base = busy ? 0.62 : 0.18;
  if (position === "middle") return `rgba(0,0,0,${Math.max(base, 0.5)})`;
  return `linear-gradient(${position === "top" ? "180deg" : "0deg"}, rgba(0,0,0,0.82) 0%, rgba(0,0,0,${Math.max(base, 0.55)}) 32%, rgba(0,0,0,${base}) 58%)`;
}

/** The original video for this beat, in sync with the sound, across trimmed pauses. */
function Footage({ pieces, beat, props }: { pieces: Piece[]; beat: TimedBeat; props: ClipVideoProps }) {
  const { settings, source, videoUrl, mediaStart } = props;
  if (!videoUrl) return null;
  const end = beat.from + beat.frames + 12;
  const focus = `${settings.focus_x * 100}% ${settings.focus_y * 100}%`;
  const fill: React.CSSProperties = { position: "absolute", width: "100%", height: "100%", objectPosition: focus };
  const fit = settings.framing === "fit" && source.width > source.height;
  return (
    <AbsoluteFill style={{ transform: `scale(${settings.zoom})`, transformOrigin: focus }}>
      {pieces
        .filter((p) => p.from < end && p.from + p.frames > beat.from)
        .map((piece) => {
          const trimBefore = Math.max(0, Math.round((piece.source - mediaStart) * FPS));
          return (
            <Sequence key={piece.from} from={piece.from - beat.from} durationInFrames={piece.frames}>
              {fit && <OffthreadVideo muted src={resolve(videoUrl)} trimBefore={trimBefore} style={{ ...fill, objectFit: "cover", filter: "blur(40px) brightness(0.5)", transform: "scale(1.15)" }} />}
              <OffthreadVideo muted src={resolve(videoUrl)} trimBefore={trimBefore} style={{ ...fill, objectFit: fit ? "contain" : "cover" }} />
            </Sequence>
          );
        })}
    </AbsoluteFill>
  );
}

function Print({ shape, small, cy, tones, frame, children }: { shape: "circle" | "framed"; small: boolean; cy: number; tones: Tones; frame: number; children: React.ReactNode }) {
  const enter = interpolate(frame, [0, 10], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const round = shape === "circle" || small;
  const width = small ? 260 : round ? 780 : 760;
  const height = round ? width : 880;
  const x = small ? CLIP_WIDTH - 90 - width : (CLIP_WIDTH - width) / 2;
  const y = small ? 1560 - height : cy - height / 2;
  const box: React.CSSProperties = { position: "absolute", left: x, top: y, width, height, borderRadius: round ? "50%" : 0, overflow: "hidden" };
  const offset = 46 * enter;
  return (
    <>
      <div
        style={
          round
            ? { ...box, backgroundColor: tones.accent, transform: `scale(${1.0 + 0.09 * enter})` }
            : { ...box, backgroundColor: tones.accent, transform: `translate(${offset}px, ${-offset}px)` }
        }
      />
      <div style={box}>{children}</div>
    </>
  );
}

/** Three stills of the moment, laid down like prints. */
function Photos({ cy, tones, frame, props, pieces, beat }: { cy: number; tones: Tones; frame: number; props: ClipVideoProps; pieces: Piece[]; beat: TimedBeat }) {
  return (
    <>
      {[-1, 1, 0].map((side, i) => {
        const at = i * 6;
        if (frame < at) return null;
        const t = interpolate(frame, [at, at + 9], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
        const still = Math.min(beat.frames - 1, Math.round((beat.frames * (i + 0.5)) / 3));
        return (
          <div
            key={side}
            style={{
              position: "absolute",
              left: CLIP_WIDTH / 2 - 250 + side * 170,
              top: cy - 340 + Math.abs(side) * -60 + (1 - t) * 500,
              width: 500,
              height: 620,
              padding: 22,
              paddingBottom: 80,
              background: i === 1 ? tones.accent : "#f6f4ee",
              boxShadow: "0 24px 60px rgba(0,0,0,0.45)",
              transform: `rotate(${side * 9 + (1 - t) * 14}deg)`,
              opacity: t,
            }}
          >
            <div style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden", filter: "grayscale(1) contrast(1.15)" }}>
              <Freeze frame={still}>
                <Footage pieces={pieces} beat={beat} props={props} />
              </Freeze>
            </div>
          </div>
        );
      })}
    </>
  );
}

const mainWord = (words: TimedWord[]) => words.find((w) => w.weight === "hero") ?? words.find((w) => w.weight === "accent") ?? words.find((w) => w.weight === "strong") ?? words.at(-1)!;
const bare = (text: string) => text.replace(/^["'“‘«(]+|["'”’»).,;:!?…]+$/g, "");

function Ghost({ words, tones, frame, y }: { words: TimedWord[]; tones: Tones; frame: number; y: number }) {
  return (
    <p style={{ position: "absolute", left: 120 - frame * 2.2, top: y - 260, margin: 0, whiteSpace: "nowrap", fontSize: 460, lineHeight: 1, fontWeight: 800, letterSpacing: "-0.06em", color: tones.text, opacity: 0.1, filter: "blur(3px)" }}>
      {bare(mainWord(words).text)}
    </p>
  );
}

function Masthead({ tones, left, right }: { tones: Tones; left: string; right: string }) {
  return (
    <div style={{ position: "absolute", left: 80, right: 80, top: 120, display: "flex", justifyContent: "space-between", gap: 40, borderBottom: `2px solid ${tones.line}`, paddingBottom: 14, fontSize: 24, fontWeight: 500, color: tones.text, whiteSpace: "nowrap" }}>
      <span>{left}</span>
      <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{right}</span>
    </div>
  );
}

// ---------- Words ----------

const SAFE = 90;
const LINE_CHARS = 17;
const BODY = 88;

interface Line {
  words: TimedWord[];
  hero: boolean;
  size: number;
}

/** Breaks a beat into lines: heroes alone and as wide as they can be, the rest in short lines. */
export function layoutLines(words: TimedWord[], maxHeight: number, width = CLIP_WIDTH - SAFE * 2): Line[] {
  const lines: Line[] = [];
  let current: TimedWord[] = [];
  const flush = () => {
    if (current.length) {
      const chars = current.reduce((n, w) => n + w.text.length + 1, -1);
      lines.push({ words: current, hero: false, size: Math.min(BODY, width / (chars * 0.58)) });
    }
    current = [];
  };
  for (const word of words) {
    if (word.weight === "hero") {
      flush();
      lines.push({ words: [word], hero: true, size: Math.min(230, width / (word.text.length * 0.6)) });
      continue;
    }
    if (current.length && current.reduce((n, w) => n + w.text.length + 1, 0) + word.text.length > LINE_CHARS) flush();
    current.push(word);
  }
  flush();
  const height = lines.reduce((h, l) => h + l.size * 1.12, 0);
  const scale = Math.min(1, maxHeight / height);
  return lines.map((l) => ({ ...l, size: Math.floor(l.size * scale) }));
}

function Type({ beat, frame, tones, position, roomy, motif, last }: { beat: TimedBeat; frame: number; tones: Tones; position: "top" | "middle" | "bottom"; roomy: boolean; motif: string; last: boolean }) {
  const lines = useMemo(() => (motif === "multiply" ? layoutLines(beat.words, 460, 760) : layoutLines(beat.words, roomy ? 1100 : 520)), [beat.words, roomy, motif]);
  const struck = motif === "slice" || motif === "cross_out" ? mainWord(beat.words).index : null;
  // The blow lands on the last stressed word: "Jordan" is sliced when "cut" is said.
  const strike = (beat.words.findLast((w) => w.weight !== "normal") ?? beat.words.at(-1)!).from - beat.from + 5;
  const centred = position === "middle";
  const place: React.CSSProperties =
    position === "top" ? { top: 215 } : position === "bottom" ? { bottom: 370 } : { top: 0, bottom: roomy ? 60 : 120, justifyContent: "center" };
  return (
    <div style={{ position: "absolute", left: SAFE, right: SAFE, display: "flex", flexDirection: "column", alignItems: centred ? "center" : "flex-start", color: motif === "multiply" ? "#fff" : tones.text, ...place }}>
      {lines.map((line) => (
        <div key={line.words[0].index} style={{ display: "flex", gap: line.size * 0.24, fontSize: line.size, lineHeight: 1.12, letterSpacing: "-0.045em", whiteSpace: "nowrap" }}>
          {line.words.map((word) => {
            const local = frame - (word.from - beat.from);
            const t = interpolate(local, [-2, 3], [0, 1], clamp);
            const heavy = word.weight !== "normal";
            const style: React.CSSProperties = {
              position: "relative",
              display: "inline-block",
              fontWeight: line.hero ? 800 : heavy ? 750 : 300,
              // An accent word on a coloured disc would vanish into it.
              color: word.weight === "accent" && motif !== "multiply" ? tones.accent : undefined,
              opacity: t,
              filter: t < 1 ? `blur(${(1 - t) * 16}px)` : undefined,
              transform: last ? undefined : `translateY(${(1 - t) * 18}px)`,
            };
            return (
              <span key={word.index} style={style}>
                {word.index === struck ? <Struck text={word.text} how={motif as "slice" | "cross_out"} frame={frame - strike} tones={tones} /> : word.text}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function Struck({ text, how, frame, tones }: { text: string; how: "slice" | "cross_out"; frame: number; tones: Tones }) {
  const t = interpolate(frame, [0, 6], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  if (t === 0) return text;
  const bar = (
    <span style={{ position: "absolute", left: "-4%", top: how === "slice" ? "53%" : "56%", width: "108%", height: how === "slice" ? "0.035em" : "0.09em", background: tones.accent, transform: `scaleX(${t}) rotate(${how === "slice" ? 0 : -1.5}deg)`, transformOrigin: "left center" }} />
  );
  if (how === "cross_out") {
    return (
      <>
        {text}
        {bar}
      </>
    );
  }
  const slip = `${t * 0.11}em`;
  return (
    <>
      <span style={{ display: "inline-block", clipPath: "inset(-20% -20% 46% -20%)", transform: `translate(-${slip}, -${t * 0.02}em)` }}>{text}</span>
      <span aria-hidden style={{ position: "absolute", left: 0, top: 0, clipPath: "inset(54% -20% -20% -20%)", transform: `translate(${slip}, ${t * 0.02}em)` }}>
        {text}
      </span>
      {bar}
    </>
  );
}

const PER_CARD = 4;

function Subtitles({ beat, frame, accent }: { beat: TimedBeat; frame: number; accent: string | null }) {
  const cards = useMemo(() => {
    const out: TimedWord[][] = [];
    for (const word of beat.words) {
      const card = out.at(-1);
      const full = !card || card.length >= PER_CARD || /[.,!?;:…]$/.test(card.at(-1)!.text);
      if (full) out.push([word]);
      else card.push(word);
    }
    return out;
  }, [beat.words]);
  const now = frame + beat.from;
  const card = cards.findLast((c) => c[0].from <= now + 1);
  if (!card || now > card.at(-1)!.to + 12) return null;
  return (
    <p style={{ position: "absolute", left: 80, right: 80, bottom: 400, margin: 0, textAlign: "center", fontWeight: 800, fontSize: 76, lineHeight: 1.15, letterSpacing: "-0.02em", color: "#fff", WebkitTextStroke: "14px #000", paintOrder: "stroke fill", textWrap: "balance" }}>
      {card.map((w) => (
        <span key={w.index} style={{ color: accent && w.weight !== "normal" ? accent : undefined }}>
          {w.text}{" "}
        </span>
      ))}
    </p>
  );
}
