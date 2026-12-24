import { Easing, interpolate, random } from "remotion";
import type { Beat } from "@/lib/clips/schema";
import { Thing, ThingDefs } from "./Thing";
import type { Tones } from "./style";

export interface MotifProps {
  motif: Beat["motif"];
  object: Beat["object"];
  /** Frame inside the beat. */
  frame: number;
  frames: number;
  /** Frames (inside the beat) where a stressed word is spoken. Never empty. */
  hits: number[];
  /** Middle of the space left free by the text. */
  cy: number;
  tones: Tones;
}

const W = 1080;
const H = 1920;
const CX = W / 2;
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ease = (frame: number, from: number, to: number, a = 0, b = 1, easing: (n: number) => number = Easing.out(Easing.cubic)) =>
  interpolate(frame, [from, Math.max(from + 1, to)], [a, b], { ...clamp, easing });

/** Moves for ideas. Every one is drawn in code, so there is nothing to license. */
export function Motif(props: MotifProps) {
  const Draw = DRAWINGS[props.motif];
  if (!Draw) return null;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
      <ThingDefs />
      <Draw {...props} />
    </svg>
  );
}

function At({ x, y, size, turn = 0, children }: { x: number; y: number; size: number; turn?: number; children: React.ReactNode }) {
  return <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${size / 100})`}>{children}</g>;
}

/** Copies pour in and pile up around the words. */
function Multiply({ object, frame, hits, tones }: MotifProps) {
  const start = Math.max(0, hits[0] - 8);
  const textY = 900;
  const columns = 7;
  const rows = 12;
  const items = [];
  for (let i = 0; i < columns * rows; i++) {
    const x = ((i % columns) + 0.5 + (random(`x${i}`) - 0.5) * 0.9) * (W / columns);
    const y = (Math.floor(i / columns) + 0.5 + (random(`y${i}`) - 0.5) * 0.9) * (H / rows);
    // Keep the words readable.
    if (Math.hypot((x - CX) * 0.8, (y - textY) * 1.35) < 370) continue;
    const at = start + (1 - y / H) * 16 + random(`d${i}`) * 8;
    if (frame < at) continue;
    const drop = ease(frame, at, at + 16, 0, 1, Easing.bounce);
    items.push({ i, x, y: -160 + (y + 160) * drop + Math.sin((frame + i * 9) / 24) * 5, size: 150 + random(`s${i}`) * 90, turn: random(`r${i}`) * 360 + drop * 120 });
  }
  return (
    <g>
      <circle cx={CX} cy={textY} r={ease(frame, start, start + 12, 0, 440, Easing.out(Easing.back(1.3)))} fill={tones.accent} />
      {items.map((o) => (
        <At key={o.i} x={o.x} y={o.y} size={o.size} turn={object === "ball" || object === "coin" || object === "star" ? o.turn : (o.turn % 40) - 20}>
          <Thing kind={object} accent={tones.accent} />
        </At>
      ))}
    </g>
  );
}

const RIM = 200;

function Basket({ y, tones, swell, hoop, front }: { y: number; tones: Tones; swell: number; hoop: boolean; front: boolean }) {
  const depth = 330;
  const strands = 9;
  const bottom = (hoop ? 105 : 135) + swell * 40;
  const lines = [];
  for (let i = 0; i <= strands; i++) {
    const a = (i / strands) * 2 - 1;
    const b = Math.max(-1, Math.min(1, a + 3 / strands));
    const c = Math.max(-1, Math.min(1, a - 3 / strands));
    const bend = (t: number) => t * (RIM + swell * 60);
    const mid = y + depth * 0.45;
    lines.push(`M${CX + a * RIM} ${y} Q${CX + bend((a + b) / 2)} ${mid} ${CX + b * bottom} ${y + depth}`, `M${CX + a * RIM} ${y} Q${CX + bend((a + c) / 2)} ${mid} ${CX + c * bottom} ${y + depth}`);
  }
  if (!front) {
    return (
      <g fill="none">
        {hoop && <rect x={CX - 270} y={y - 330} width={540} height={350} stroke={tones.line} strokeWidth={12} />}
        {hoop && <rect x={CX - 105} y={y - 170} width={210} height={150} stroke={tones.accent} strokeWidth={9} />}
        <path d={`M${CX - RIM} ${y} A${RIM} 46 0 0 1 ${CX + RIM} ${y}`} stroke={tones.accent} strokeWidth={15} />
      </g>
    );
  }
  return (
    <g fill="none">
      <path d={lines.join(" ")} stroke={tones.line} strokeWidth={hoop ? 6 : 9} strokeLinecap="round" />
      {!hoop && <ellipse cx={CX} cy={y + depth} rx={bottom} ry={26} stroke={tones.line} strokeWidth={9} />}
      <path d={`M${CX - RIM} ${y} A${RIM} 46 0 0 0 ${CX + RIM} ${y}`} stroke={tones.accent} strokeWidth={15} />
    </g>
  );
}

/** One throw per stressed word, and every one misses. */
function Miss({ object, frame, hits, cy, tones }: MotifProps) {
  const y = cy + 40;
  const throws = hits.map((hit, i) => {
    const side = i % 2 ? 1 : -1;
    const contact = hit + 4;
    const from = contact - 11;
    if (frame < from || frame > contact + 20) return null;
    const t = (frame - contact) / 11;
    const rimX = CX + side * (RIM + 35);
    const x = t < 0 ? rimX + side * -t * 280 : rimX + side * t * 330;
    const ballY = t < 0 ? y - 80 - 640 * -t * (1 + 0.25 * t) : y - 80 - 300 * t + 380 * t * t;
    return (
      <At key={i} x={x} y={ballY} size={215} turn={frame * 11 * side}>
        <Thing kind={object} accent={tones.accent} />
      </At>
    );
  });
  const knock = hits.reduce((s, h) => s + (frame >= h + 4 ? Math.sin((frame - h - 4) * 1.3) * Math.exp(-(frame - h - 4) / 5) : 0), 0);
  return (
    <g transform={`rotate(${knock * 1.6} ${CX} ${y})`}>
      <Basket y={y} tones={tones} swell={0} hoop={object === "ball"} front={false} />
      <Basket y={y} tones={tones} swell={0} hoop={object === "ball"} front />
      {throws}
    </g>
  );
}

/** The same shot, and this one goes in. */
function Score({ object, frame, hits, cy, tones }: MotifProps) {
  const y = cy + 40;
  const contact = hits.at(-1)! + 4;
  const t = frame - contact;
  const drop = t < 0 ? y - 60 + t * 62 : y - 60 + t * 24 + t * t * 1.2;
  const swell = t < 0 ? 0 : Math.sin(Math.min(Math.PI, t / 4.5)) * 1 + Math.sin(t / 2.4) * 0.15 * Math.exp(-t / 10);
  return (
    <g>
      {t >= 0 && <circle cx={CX} cy={y + 60} r={ease(frame, contact, contact + 14, 120, 620)} fill="none" stroke={tones.accent} strokeWidth={ease(frame, contact, contact + 14, 46, 0)} />}
      <Basket y={y} tones={tones} swell={swell} hoop={object === "ball"} front={false} />
      {t > -14 && drop < H + 200 && (
        <At x={CX} y={drop} size={225} turn={frame * 7}>
          <Thing kind={object} accent={tones.accent} />
        </At>
      )}
      <Basket y={y} tones={tones} swell={swell} hoop={object === "ball"} front />
    </g>
  );
}

function Rise({ object, frame, frames, hits, cy, tones }: MotifProps) {
  const steps = 5;
  const width = 176;
  const base = cy + 430;
  const last = Math.max(hits.at(-1)! + 6, frames * 0.6);
  const climbed = interpolate(frame, [4, last], [0, steps - 1], clamp);
  const step = Math.floor(climbed);
  const within = climbed - step;
  const move = Easing.inOut(Easing.quad)(within);
  const topOf = (i: number) => base - 120 - i * 130;
  const x = 100 + width / 2 + (step + move) * width;
  const y = topOf(step) + (topOf(Math.min(steps - 1, step + 1)) - topOf(step)) * move - Math.sin(Math.PI * within) * 90 - 85;
  return (
    <g>
      {Array.from({ length: steps }, (_, i) => {
        const height = (base - topOf(i)) * ease(frame, i * 2, i * 2 + 10);
        return <rect key={i} x={100 + i * width} y={base - height} width={width - 10} height={height} fill={i <= Math.round(climbed) ? tones.accent : tones.line} opacity={i <= Math.round(climbed) ? 1 : 0.22} />;
      })}
      <At x={x} y={y} size={170} turn={object === "ball" ? frame * 5 : 0}>
        <Thing kind={object} accent={tones.accent} />
      </At>
    </g>
  );
}

function Fall({ object, frame, hits, cy, tones }: MotifProps) {
  const floor = cy + 330;
  const land = hits.at(-1)! + 5;
  const t = Math.min(1, Math.max(0, frame / Math.max(1, land)));
  const y = -200 + (floor - 100 + 200) * t * t * t;
  const after = frame - land;
  return (
    <g>
      <rect x={0} y={floor} width={W} height={8} fill={tones.line} opacity={0.5} />
      {after < 0 && [-60, 0, 60].map((dx) => <line key={dx} x1={CX + dx} x2={CX + dx} y1={y - 480} y2={y - 150} stroke={tones.line} strokeWidth={6} opacity={0.35 * t} />)}
      {after >= 0 &&
        [-160, -118, -70, -20, 20, 70, 118, 160].map((a, i) => {
          const length = ease(after, 0, 7, 0, 170 + random(`c${i}`) * 220);
          return <line key={a} x1={CX} y1={floor} x2={CX + Math.sin((a * Math.PI) / 180) * length * 1.6} y2={floor + Math.abs(Math.cos((a * Math.PI) / 360)) * length * 0.8 + 6} stroke={tones.accent} strokeWidth={9} strokeLinecap="round" />;
        })}
      <At x={CX} y={after >= 0 ? floor - 105 : y} size={230} turn={after >= 0 ? 24 : frame * 6}>
        <Thing kind={object} accent={tones.accent} />
      </At>
    </g>
  );
}

function Clock({ frame, frames, cy, tones }: MotifProps) {
  const turn = 900 * Easing.out(Easing.quad)(Math.min(1, frame / Math.max(1, frames)));
  const scale = ease(frame, 0, 10, 0.86, 1);
  return (
    <g transform={`translate(${CX} ${cy}) scale(${scale})`}>
      <circle r={370} fill="none" stroke={tones.line} strokeWidth={14} />
      {Array.from({ length: 60 }, (_, i) => (
        <line key={i} y1={-335} y2={i % 5 ? -315 : -280} stroke={tones.line} strokeWidth={i % 5 ? 4 : 11} opacity={i % 5 ? 0.45 : 1} transform={`rotate(${i * 6})`} />
      ))}
      <line y1={30} y2={-180} stroke={tones.line} strokeWidth={22} strokeLinecap="round" transform={`rotate(${turn / 12 + 290})`} />
      <line y1={40} y2={-265} stroke={tones.line} strokeWidth={13} strokeLinecap="round" transform={`rotate(${turn})`} />
      <line y1={70} y2={-300} stroke={tones.accent} strokeWidth={7} strokeLinecap="round" transform={`rotate(${Math.floor(frame / 5) * 6})`} />
      <circle r={20} fill={tones.accent} />
    </g>
  );
}

function Alone({ frame, cy, tones }: MotifProps) {
  const floor = cy + 400;
  const light = ease(frame, 2, 18);
  return (
    <g>
      <ellipse cx={CX} cy={floor} rx={330 * light} ry={56 * light} fill={tones.accent} opacity={0.9} />
      <polygon points={`${CX - 40},-20 ${CX + 40},-20 ${CX + 330},${floor} ${CX - 330},${floor}`} fill="url(#sdf-beam)" opacity={0.6 * light} />
      <At x={CX} y={floor - 66} size={150}>
        <Thing kind="person" accent={tones.accent} />
      </At>
      <ellipse cx={CX} cy={floor + 14} rx={62} ry={9} fill="#000" opacity={0.35} />
    </g>
  );
}

function Grow({ frame, frames, hits, cy, tones }: MotifProps) {
  const ground = cy + 420;
  const end = Math.max(hits.at(-1)! + 8, frames * 0.65);
  const t = ease(frame, 2, end, 0, 1, Easing.inOut(Easing.quad));
  const height = 760;
  const leaf = (at: number, side: number, size: number) => {
    const open = Math.max(0, Math.min(1, (t - at) * 5));
    const y = ground - at * height;
    return (
      <g key={at} transform={`translate(${CX + Math.sin(at * 5) * 22} ${y}) scale(${side * open * size} ${open * size})`}>
        <path d="M0 0 C50 -90 150 -110 215 -80 C190 0 100 40 0 0 Z" fill={tones.line} opacity={0.9} />
      </g>
    );
  };
  const points = Array.from({ length: 41 }, (_, i) => {
    const at = (i / 40) * t;
    return `${CX + Math.sin(at * 5) * 22},${ground - at * height}`;
  });
  const bloom = Math.max(0, Math.min(1, (t - 0.86) * 8));
  return (
    <g>
      <rect x={140} y={ground} width={800} height={8} fill={tones.line} opacity={0.5} />
      <polyline points={points.join(" ")} fill="none" stroke={tones.line} strokeWidth={15} strokeLinecap="round" />
      {[leaf(0.22, 1, 0.9), leaf(0.4, -1, 1), leaf(0.58, 1, 0.9), leaf(0.74, -1, 0.7)]}
      <g transform={`translate(${CX + Math.sin(5) * 22} ${ground - height}) scale(${bloom})`}>
        {Array.from({ length: 8 }, (_, i) => (
          <ellipse key={i} cy={-62} rx={34} ry={62} fill={tones.accent} transform={`rotate(${i * 45})`} />
        ))}
        <circle r={36} fill={tones.page} />
      </g>
    </g>
  );
}

const NODES = [
  [-330, -250],
  [320, -300],
  [380, 120],
  [40, 380],
  [-360, 200],
] as const;

function Diagram({ object, frame, hits, cy, tones }: MotifProps) {
  return (
    <g transform={`translate(${CX} ${cy})`}>
      {NODES.map(([x, y], i) => {
        const at = hits[i] ?? hits.at(-1)! + (i - hits.length + 1) * 7;
        const drawn = ease(frame, at - 4, at + 5);
        const lit = frame >= at + 3;
        return (
          <g key={i}>
            <line x2={x * drawn} y2={y * drawn} stroke={lit ? tones.accent : tones.line} strokeWidth={9} />
            <circle cx={x} cy={y} r={76 * ease(frame, at, at + 9, 0, 1, Easing.out(Easing.back(2)))} fill={lit ? tones.accent : tones.page} stroke={tones.line} strokeWidth={8} />
          </g>
        );
      })}
      <circle r={150} fill={tones.page} stroke={tones.line} strokeWidth={10} />
      <At x={0} y={0} size={170}>
        <Thing kind={object} accent={tones.accent} />
      </At>
    </g>
  );
}

/** Stage lights that go out, one for each stressed word. */
function LightsOut({ frame, hits }: MotifProps) {
  const lamps = Math.max(4, hits.length);
  return (
    <g>
      {Array.from({ length: lamps }, (_, i) => {
        const off = hits.length >= lamps ? hits[i] : hits[0] + i * 7;
        const on = frame < off ? 1 : frame < off + 3 ? 0.35 : 0;
        const x = ((i + 0.5) / lamps) * W;
        const lean = (CX - x) * 0.35;
        return (
          <g key={i}>
            <polygon points={`${x - 26},70 ${x + 26},70 ${x + lean + 210},1500 ${x + lean - 210},1500`} fill="url(#sdf-beam)" opacity={on} />
            <rect x={x - 42} y={20} width={84} height={56} rx={10} fill={on ? "#ffffff" : "#3a3a3a"} />
          </g>
        );
      })}
    </g>
  );
}

function Reveal({ object, frame, hits, cy, tones }: MotifProps) {
  const at = hits[0];
  const open = ease(frame, at - 3, at + 16, 0.02, 1, Easing.inOut(Easing.cubic));
  const half = 390 * open;
  return (
    <g>
      <rect x={CX - half} y={cy - 440} width={half * 2} height={880} fill={tones.accent} />
      {Array.from({ length: 12 }, (_, i) => (
        <polygon key={i} points={`0,0 ${520},-34 ${520},34`} fill="#fff" opacity={0.16 * open} transform={`translate(${CX} ${cy}) rotate(${i * 30 + frame * 0.6}) scale(${open * 0.72})`} />
      ))}
      <At x={CX} y={cy} size={360 * open}>
        <Thing kind={object} accent={tones.page} />
      </At>
    </g>
  );
}

function Versus({ object, frame, hits, cy, tones }: MotifProps) {
  const enter = ease(frame, 0, 12);
  const win = ease(frame, hits.at(-1)!, hits.at(-1)! + 10);
  return (
    <g>
      <polygon points={`0,${cy - 430} ${620 * enter},${cy - 430} ${460 * enter},${cy + 430} 0,${cy + 430}`} fill={tones.line} opacity={0.16} />
      <polygon points={`${W},${cy - 430} ${W - 440 * enter},${cy - 430} ${W - 600 * enter},${cy + 430} ${W},${cy + 430}`} fill={tones.accent} />
      <At x={-200 + 460 * enter} y={cy} size={300 - 90 * win}>
        <Thing kind={object} accent={tones.accent} />
      </At>
      <At x={W + 200 - 460 * enter} y={cy} size={300 + 110 * win}>
        <Thing kind={object} accent={tones.page} />
      </At>
    </g>
  );
}

const TREND = [0.08, 0.2, 0.15, 0.36, 0.3, 0.52, 0.6, 0.94];

function Chart({ motif, frame, frames, hits, cy, tones }: MotifProps) {
  const left = 130;
  const width = 820;
  const top = cy - 380;
  const height = 760;
  const values = motif === "chart_up" ? TREND : TREND.map((v) => 1 - v);
  const end = Math.max(hits.at(-1)! + 8, frames * 0.6);
  const t = ease(frame, 2, end, 0, 1, Easing.inOut(Easing.quad)) * (values.length - 1);
  const points = values.slice(0, Math.floor(t) + 1).map((v, i) => [left + (i / (values.length - 1)) * width, top + (1 - v) * height]);
  if (t < values.length - 1) {
    const i = Math.floor(t);
    const v = values[i] + (values[i + 1] - values[i]) * (t - i);
    points.push([left + (t / (values.length - 1)) * width, top + (1 - v) * height]);
  }
  const [x, y] = points.at(-1)!;
  return (
    <g>
      {[0, 0.25, 0.5, 0.75, 1].map((g) => (
        <rect key={g} x={left} y={top + g * height} width={width} height={4} fill={tones.line} opacity={g === 1 ? 0.8 : 0.18} />
      ))}
      <polygon points={`${left},${top + height} ${points.map((p) => p.join(",")).join(" ")} ${x},${top + height}`} fill={tones.accent} opacity={0.2} />
      <polyline points={points.map((p) => p.join(",")).join(" ")} fill="none" stroke={tones.accent} strokeWidth={20} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x} cy={y} r={32} fill={tones.accent} stroke={tones.line} strokeWidth={9} />
    </g>
  );
}

// "photos", "slice" and "cross_out" are drawn by the clip itself: they need the footage or the words.
const DRAWINGS: Partial<Record<Beat["motif"], (props: MotifProps) => React.ReactNode>> = {
  multiply: Multiply,
  miss: Miss,
  score: Score,
  rise: Rise,
  fall: Fall,
  clock: Clock,
  alone: Alone,
  grow: Grow,
  diagram: Diagram,
  lights_out: LightsOut,
  reveal: Reveal,
  versus: Versus,
  chart_up: Chart,
  chart_down: Chart,
};
