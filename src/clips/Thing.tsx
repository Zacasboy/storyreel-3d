import type { Beat } from "@/lib/clips/schema";

/** Small grey props the motifs move around. Drawn inside a 100 x 100 box centred on 0,0. */
export function Thing({ kind, accent }: { kind: Beat["object"]; accent: string }) {
  switch (kind) {
    case "ball":
      return (
        <g>
          <circle r={50} fill="url(#sdf-ball)" />
          <g fill="none" stroke="#1a1a1a" strokeWidth={2.4} opacity={0.8}>
            <path d="M-50 0 Q0 16 50 0" />
            <path d="M0 -50 Q14 0 0 50" />
            <path d="M-36 -35 Q-6 -4 -33 38" />
            <path d="M36 -35 Q10 -2 33 38" />
          </g>
        </g>
      );
    case "paper":
      return (
        <g>
          <polygon points="-44,-18 -22,-46 12,-49 42,-26 49,8 30,42 -6,49 -38,34 -50,6" fill="#cfcdc8" />
          <polygon points="-22,-46 12,-49 2,-16 -26,-10" fill="#f0eeea" />
          <polygon points="12,-49 42,-26 22,-4 2,-16" fill="#dddbd6" />
          <polygon points="42,-26 49,8 22,-4" fill="#aaa8a3" />
          <polygon points="-44,-18 -26,-10 -30,18 -50,6" fill="#b9b7b2" />
          <polygon points="-26,-10 2,-16 22,-4 8,24 -30,18" fill="#e6e4df" />
          <polygon points="22,-4 49,8 30,42 8,24" fill="#8f8d89" />
          <polygon points="-30,18 8,24 -6,49 -38,34" fill="#a19f9a" />
        </g>
      );
    case "coin":
      return (
        <g>
          <circle r={50} fill="url(#sdf-ball)" />
          <circle r={38} fill="none" stroke="#4b4b4b" strokeWidth={3} />
          <path d="M0 -24 L21 0 L0 24 L-21 0 Z" fill={accent} />
        </g>
      );
    case "book":
      return (
        <g>
          <path d="M0 -30 C-14 -42 -36 -42 -50 -34 V34 C-36 26 -14 26 0 38 Z" fill="#e9e7e2" />
          <path d="M0 -30 C14 -42 36 -42 50 -34 V34 C36 26 14 26 0 38 Z" fill="#bdbbb6" />
          <path d="M-40 -20 q16 -5 30 4 M-40 -4 q16 -5 30 4 M-40 12 q16 -5 30 4" fill="none" stroke="#777" strokeWidth={3} />
          <path d="M26 -38 V-4 L33 -11 L40 -5 V-38 Z" fill={accent} />
        </g>
      );
    case "bulb":
      return (
        <g>
          <path d="M0 -50 C27 -50 40 -30 36 -8 C33 8 19 12 17 26 H-17 C-19 12 -33 8 -36 -8 C-40 -30 -27 -50 0 -50 Z" fill="url(#sdf-ball)" />
          <path d="M-12 24 L-8 -8 L0 4 L8 -8 L12 24" fill="none" stroke={accent} strokeWidth={4} strokeLinejoin="round" />
          <rect x={-16} y={28} width={32} height={8} rx={4} fill="#8a8a8a" />
          <rect x={-12} y={39} width={24} height={8} rx={4} fill="#6a6a6a" />
        </g>
      );
    case "heart":
      return <path d="M0 44 C-62 4 -52 -44 -22 -42 C-8 -41 -2 -30 0 -22 C2 -30 8 -41 22 -42 C52 -44 62 4 0 44 Z" fill={accent} />;
    case "phone":
      return (
        <g>
          <rect x={-27} y={-50} width={54} height={100} rx={10} fill="#1d1d1d" stroke="#bdbdbd" strokeWidth={3} />
          <rect x={-21} y={-40} width={42} height={76} rx={3} fill="#dedcd7" />
          <rect x={-15} y={-32} width={26} height={12} rx={5} fill="#a8a6a2" />
          <rect x={-9} y={-14} width={26} height={12} rx={5} fill={accent} />
          <rect x={-15} y={4} width={20} height={12} rx={5} fill="#a8a6a2" />
        </g>
      );
    case "person":
      return (
        <g fill="url(#sdf-ball)">
          <circle cy={-30} r={18} />
          <path d="M-30 50 V18 C-30 0 -18 -7 0 -7 C18 -7 30 0 30 18 V50 Z" />
        </g>
      );
    case "gear":
      return (
        <g>
          {[0, 45, 90, 135].map((a) => (
            <rect key={a} x={-10} y={-50} width={20} height={100} rx={4} fill="#a5a5a5" transform={`rotate(${a})`} />
          ))}
          <circle r={37} fill="url(#sdf-ball)" />
          <circle r={14} fill={accent} />
        </g>
      );
    case "star":
      return <polygon points="0,-50 14,-17 49,-15 22,8 31,42 0,23 -31,42 -22,8 -49,-15 -14,-17" fill="url(#sdf-ball)" />;
  }
}

/** Shared gradients: one per SVG that draws a Thing. */
export function ThingDefs() {
  return (
    <defs>
      <radialGradient id="sdf-ball" cx="0.36" cy="0.28" r="0.8">
        <stop offset="0" stopColor="#f4f4f4" />
        <stop offset="0.45" stopColor="#b4b4b4" />
        <stop offset="1" stopColor="#3a3a3a" />
      </radialGradient>
      <linearGradient id="sdf-beam" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
        <stop offset="1" stopColor="#fff" stopOpacity="0" />
      </linearGradient>
    </defs>
  );
}
