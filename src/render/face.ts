import type { Character } from "@/lib/story/schema";
import { EMOTIONS } from "@/lib/story/schema";

/**
 * The face is drawn in 2D on a canvas and wrapped onto the head sphere,
 * the way hand-drawn cartoon faces sit on simple 3D heads: almond eyes with
 * a heavy upper lid, thick brows, a hooked line for the nose, a small mouth
 * and a warm blush on the lower face.
 *
 * The texture is equirectangular (2:1). On a three.js SphereGeometry the
 * front of the head (+Z, towards the camera) is at u = 0.25, so the face is
 * drawn centred at x = W / 4.
 */

export type Emotion = (typeof EMOTIONS)[number];

export interface Expression {
  /** How much the upper lid covers the eye, 0 (wide open) to 1 (closed). */
  lid: number;
  /** Lid tilt: positive droops the outer corners (sad), negative raises them (angry). */
  lidTilt: number;
  /** Brow height offset in radians of head (positive = raised). */
  browLift: number;
  /** Brow angle: positive raises the inner ends (sad, worried), negative lowers them (angry). */
  browAngle: number;
  /** Pupils' horizontal look, -1 left to 1 right. */
  look: number;
  /** -1 frown, 0 flat, 1 smile. */
  mouthCurve: number;
  /** 0 closed to 1 wide open (also driven by speech). */
  mouthOpen: number;
  /** Eyes squeezed into happy arcs. */
  happyEyes: boolean;
  tears: boolean;
  blush: number;
}

export const NEUTRAL: Expression = {
  lid: 0.38,
  lidTilt: 0,
  browLift: 0,
  browAngle: 0,
  look: 0,
  mouthCurve: 0,
  mouthOpen: 0,
  happyEyes: false,
  tears: false,
  blush: 0.45,
};

export const EXPRESSIONS: Record<Emotion, Expression> = {
  neutral: NEUTRAL,
  happy: { ...NEUTRAL, lid: 0.15, browLift: 0.04, mouthCurve: 1, happyEyes: true, blush: 0.6 },
  sad: { ...NEUTRAL, lid: 0.42, lidTilt: 0.35, browAngle: 0.45, mouthCurve: -0.7, blush: 0.5 },
  crying: { ...NEUTRAL, lid: 0.45, lidTilt: 0.4, browAngle: 0.55, mouthCurve: -1, tears: true, blush: 0.75 },
  angry: { ...NEUTRAL, lid: 0.32, lidTilt: -0.35, browLift: -0.03, browAngle: -0.55, mouthCurve: -0.5, blush: 0.6 },
  surprised: { ...NEUTRAL, lid: 0.0, browLift: 0.07, mouthOpen: 0.7, blush: 0.4 },
  scared: { ...NEUTRAL, lid: 0.02, browLift: 0.05, browAngle: 0.45, mouthOpen: 0.35, mouthCurve: -0.5 },
  tired: { ...NEUTRAL, lid: 0.6, lidTilt: 0.15, browAngle: 0.15 },
  smug: { ...NEUTRAL, lid: 0.52, lidTilt: -0.1, browAngle: -0.15, look: 0.5, mouthCurve: 0.55 },
  thoughtful: { ...NEUTRAL, lid: 0.45, browAngle: 0.15, browLift: 0.02, look: -0.6, mouthCurve: -0.15 },
};

export const FACE_TEXTURE_WIDTH = 2048;
export const FACE_TEXTURE_HEIGHT = 1024;

const INK = "#1a1420";

function shade(hex: string, amount: number): string {
  const n = parseInt(hex.replace("#", ""), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c * (1 + amount))));
  const r = f((n >> 16) & 255);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return `rgb(${r}, ${g}, ${b})`;
}

/** Iris colour from the character: dark brown by default, blue for fair blond characters. */
function irisColor(character: Character): string {
  const hair = parseInt(character.hair_color.replace("#", ""), 16);
  const brightness = ((hair >> 16) & 255) * 0.3 + ((hair >> 8) & 255) * 0.59 + (hair & 255) * 0.11;
  return brightness > 150 ? "#3b5fa8" : "#3a2418";
}

export function drawFace(
  ctx: CanvasRenderingContext2D,
  character: Character,
  expression: Expression,
): void {
  const W = FACE_TEXTURE_WIDTH;
  const H = FACE_TEXTURE_HEIGHT;
  const S = W / (2 * Math.PI); // pixels per radian on the sphere
  const cx = W / 4;
  const cy = H / 2;

  // Skin, wrapped all around the head.
  ctx.fillStyle = character.skin_tone;
  ctx.fillRect(0, 0, W, H);

  // Warm blush across the lower face, as in the reference style.
  if (expression.blush > 0) {
    const blush = ctx.createRadialGradient(cx, cy + 0.36 * S, 0.05 * S, cx, cy + 0.36 * S, 0.62 * S);
    blush.addColorStop(0, `rgba(235, 96, 70, ${0.42 * expression.blush})`);
    blush.addColorStop(1, "rgba(235, 96, 70, 0)");
    ctx.fillStyle = blush;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 0.36 * S, 0.62 * S, 0.3 * S, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const eyeY = cy - 0.02 * S;
  const eyeDX = 0.32 * S;
  const eyeW = 0.185 * S; // half width
  const eyeH = 0.1 * S; // half height
  const iris = irisColor(character);

  for (const side of [-1, 1] as const) {
    const ex = cx + side * eyeDX;

    if (expression.lid >= 0.95 && !expression.happyEyes) {
      // Closed eye (blink): a lash line where the eye would be.
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.04 * S;
      ctx.beginPath();
      ctx.moveTo(ex - eyeW, eyeY);
      ctx.quadraticCurveTo(ex, eyeY + eyeH * 0.7, ex + eyeW, eyeY);
      ctx.stroke();
    } else if (expression.happyEyes) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.035 * S;
      ctx.beginPath();
      ctx.arc(ex, eyeY + 0.05 * S, eyeW * 0.8, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    } else {
      // Almond eye shape.
      const almond = new Path2D();
      almond.moveTo(ex - eyeW, eyeY);
      almond.bezierCurveTo(ex - eyeW * 0.5, eyeY - eyeH * 1.5, ex + eyeW * 0.5, eyeY - eyeH * 1.5, ex + eyeW, eyeY);
      almond.bezierCurveTo(ex + eyeW * 0.5, eyeY + eyeH * 1.2, ex - eyeW * 0.5, eyeY + eyeH * 1.2, ex - eyeW, eyeY);

      ctx.save();
      ctx.clip(almond);
      ctx.fillStyle = "#fbf6f0";
      ctx.fillRect(ex - eyeW, eyeY - eyeH * 2, eyeW * 2, eyeH * 4);
      const irisX = ex + expression.look * eyeW * 0.4;
      const irisR = eyeH * 1.05;
      ctx.fillStyle = iris;
      ctx.beginPath();
      ctx.arc(irisX, eyeY + eyeH * 0.1, irisR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#120c10";
      ctx.beginPath();
      ctx.arc(irisX, eyeY + eyeH * 0.1, irisR * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.beginPath();
      ctx.arc(irisX + irisR * 0.35, eyeY - irisR * 0.3, irisR * 0.2, 0, Math.PI * 2);
      ctx.fill();

      // Upper lid: skin coloured, covering the top of the eye, tilted per emotion.
      const lidBottom = eyeY - eyeH * 1.3 + expression.lid * eyeH * 2.5;
      const tilt = expression.lidTilt * eyeH * 1.4 * side; // outer corner is at side * eyeW
      ctx.fillStyle = shade(character.skin_tone, -0.06);
      ctx.beginPath();
      ctx.moveTo(ex - eyeW * 1.2, eyeY - eyeH * 3);
      ctx.lineTo(ex + eyeW * 1.2, eyeY - eyeH * 3);
      ctx.lineTo(ex + eyeW * 1.2, lidBottom + tilt);
      ctx.lineTo(ex - eyeW * 1.2, lidBottom - tilt);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Heavy lid line along the lid edge, thin line along the lower lid.
      ctx.save();
      ctx.clip(almond);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.045 * S;
      ctx.beginPath();
      ctx.moveTo(ex - eyeW * 1.2, lidBottom - tilt);
      ctx.lineTo(ex + eyeW * 1.2, lidBottom + tilt);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.022 * S;
      ctx.stroke(almond);

      // Upper lash line extends a little past the outer corner.
      ctx.lineWidth = 0.03 * S;
      ctx.beginPath();
      ctx.moveTo(ex + side * eyeW * 0.6, eyeY - eyeH * 1.0);
      ctx.quadraticCurveTo(ex + side * eyeW * 1.05, eyeY - eyeH * 0.6, ex + side * eyeW * 1.2, eyeY - eyeH * 0.15);
      ctx.stroke();

      if (expression.tears) {
        ctx.strokeStyle = "rgba(90, 160, 235, 0.95)";
        ctx.lineWidth = 0.035 * S;
        ctx.beginPath();
        ctx.moveTo(ex + side * eyeW * 0.2, eyeY + eyeH * 0.9);
        ctx.quadraticCurveTo(ex + side * eyeW * 0.35, eyeY + 0.25 * S, ex + side * eyeW * 0.25, eyeY + 0.38 * S);
        ctx.stroke();
      }
    }

    // Brows: thick rounded bars, angled by emotion.
    const browY = eyeY - 0.2 * S - expression.browLift * S;
    const inner = cx + side * (eyeDX - eyeW * 0.85);
    const outer = cx + side * (eyeDX + eyeW * 1.05);
    const innerY = browY - expression.browAngle * 0.07 * S;
    const outerY = browY + expression.browAngle * 0.03 * S;
    ctx.strokeStyle = shade(character.hair_color === "#000000" ? "#1a1420" : character.hair_color, -0.45);
    ctx.lineWidth = 0.075 * S;
    ctx.beginPath();
    ctx.moveTo(inner, innerY);
    ctx.quadraticCurveTo((inner + outer) / 2, Math.min(innerY, outerY) - 0.025 * S, outer, outerY);
    ctx.stroke();
  }

  // Nose: a small hooked line.
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.022 * S;
  ctx.beginPath();
  ctx.moveTo(cx - 0.01 * S, cy + 0.06 * S);
  ctx.quadraticCurveTo(cx - 0.045 * S, cy + 0.2 * S, cx - 0.01 * S, cy + 0.215 * S);
  ctx.quadraticCurveTo(cx + 0.03 * S, cy + 0.225 * S, cx + 0.035 * S, cy + 0.2 * S);
  ctx.stroke();

  // Mouth.
  const mouthY = cy + 0.33 * S;
  const mouthW = 0.085 * S;
  ctx.fillStyle = "#3a1418";
  ctx.strokeStyle = INK;
  if (expression.mouthOpen > 0.05) {
    const h = 0.02 * S + expression.mouthOpen * 0.07 * S;
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + h * 0.3, mouthW * (0.8 + expression.mouthOpen * 0.2), h, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 0.015 * S;
    ctx.stroke();
  } else {
    const curve = expression.mouthCurve * 0.035 * S;
    ctx.lineWidth = 0.028 * S;
    ctx.beginPath();
    ctx.moveTo(cx - mouthW, mouthY - curve * 0.6);
    ctx.quadraticCurveTo(cx, mouthY + curve, cx + mouthW, mouthY - curve * 0.6);
    ctx.stroke();
  }
}
