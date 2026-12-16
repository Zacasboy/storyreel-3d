import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Character } from "@/lib/story/schema";
import { drawFace, EXPRESSIONS, FACE_TEXTURE_HEIGHT, FACE_TEXTURE_WIDTH, type Emotion, type Expression } from "./face";
import { outlined, toonMaterial } from "./toon";

/**
 * Procedural cartoon character built from the story JSON.
 *
 * Proportions follow the target style: a big round head (about a third of
 * the body height for adults), a short neck, a boxy torso, long tube arms
 * hanging straight with round hands, and straight legs. Units are metres-ish;
 * an adult stands about 4.1 units tall, feet at y = 0.
 */

export interface CharacterRig {
  root: THREE.Group;
  /** World-space height of the eyes, for framing shots. */
  eyeHeight: number;
  headCenter: THREE.Vector3;
  setExpression(emotion: Emotion, mouthOpen?: number, blink?: boolean): void;
  setPose(action: string): void;
  /** Idle life at time `t` seconds: breathing, a slight head sway. Deterministic. */
  animate(t: number): void;
  dispose(): void;
}

const ADULT = {
  headR: 0.5,
  neckH: 0.2,
  torsoH: 1.3,
  torsoW: 0.96,
  torsoD: 0.5,
  armR: 0.13,
  armL: 1.2,
  handR: 0.15,
  legH: 1.55,
  legW: 0.36,
};

function bodyScale(character: Character): { body: number; head: number } {
  switch (character.age_group) {
    case "child":
      return { body: 0.55, head: 0.85 };
    case "teen":
      return { body: 0.88, head: 0.95 };
    case "elder":
      return { body: 0.96, head: 1 };
    default:
      return { body: 1, head: 1 };
  }
}

function lighten(hex: string, amount: number): THREE.Color {
  return new THREE.Color(hex).lerp(new THREE.Color("#ffffff"), amount);
}

export function buildCharacter(character: Character): CharacterRig {
  const { body: k, head: hk } = bodyScale(character);
  const P = ADULT;
  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x);

  const root = new THREE.Group();
  root.name = character.id;

  const skin = track(toonMaterial(character.skin_tone));
  const top = track(toonMaterial(character.top_color));
  const bottom = track(toonMaterial(character.bottom_color));
  const hair = track(toonMaterial(character.hair_color));
  hair.side = THREE.DoubleSide;

  const isDress = character.top_style === "dress";
  const legH = P.legH * k;
  const torsoH = P.torsoH * k;
  const torsoW = P.torsoW * k * (character.gender === "female" ? 0.92 : 1);
  const torsoD = P.torsoD * k;
  const headR = P.headR * hk;

  // Legs.
  const legGeo = track(new RoundedBoxGeometry(P.legW * k, legH, P.legW * k * 1.05, 3, 0.06 * k));
  for (const side of [-1, 1]) {
    const leg = outlined(legGeo, isDress ? skin : bottom);
    leg.position.set(side * torsoW * 0.22, legH / 2, 0);
    root.add(leg);
    const shoeGeo = track(new RoundedBoxGeometry(P.legW * k * 1.1, 0.12 * k, P.legW * k * 1.5, 3, 0.05 * k));
    const shoe = outlined(shoeGeo, track(toonMaterial("#3b2a24")));
    shoe.position.set(side * torsoW * 0.22, 0.06 * k, 0.06 * k);
    root.add(shoe);
  }

  // Torso.
  const torsoGeo = track(new RoundedBoxGeometry(torsoW, torsoH, torsoD, 4, 0.16 * k));
  const torso = outlined(torsoGeo, top);
  const torsoY = legH + torsoH / 2 - 0.05 * k;
  torso.position.y = torsoY;
  root.add(torso);

  if (isDress) {
    // Skirt: a short flared cylinder under the torso.
    const skirtGeo = track(new THREE.CylinderGeometry(torsoW * 0.5, torsoW * 0.62, legH * 0.45, 24));
    const skirt = outlined(skirtGeo, track(toonMaterial(character.bottom_color)));
    skirt.position.y = legH - legH * 0.2;
    root.add(skirt);
  }

  // Shirt front: neckline and buttons, the details that make the clothes read.
  const frontZ = torsoD / 2 + 0.002;
  const neckline = new THREE.Shape();
  const nw = torsoW * (character.top_style === "cardigan" || character.top_style === "jacket" ? 0.32 : 0.13);
  const nd = character.top_style === "tshirt" || character.top_style === "hoodie" ? 0.1 : character.top_style === "shirt" ? 0.16 : 0.3;
  neckline.moveTo(-nw, 0);
  neckline.lineTo(nw, 0);
  neckline.lineTo(0, -nd * k);
  neckline.closePath();
  const innerColor =
    character.top_style === "cardigan" || character.top_style === "jacket" || character.top_style === "suit"
      ? lighten(character.top_color, 0.75)
      : new THREE.Color(character.skin_tone);
  const neckMesh = new THREE.Mesh(track(new THREE.ShapeGeometry(neckline)), track(toonMaterial(innerColor)));
  neckMesh.position.set(0, torsoY + torsoH / 2 - 0.01, frontZ);
  root.add(neckMesh);

  if (character.top_style === "cardigan" || character.top_style === "jacket" || character.top_style === "suit") {
    // Open front: a lighter undershirt panel down the middle.
    const panel = new THREE.Mesh(
      track(new THREE.PlaneGeometry(torsoW * 0.3, torsoH * 0.92)),
      track(toonMaterial(innerColor)),
    );
    panel.position.set(0, torsoY - torsoH * 0.04, frontZ);
    root.add(panel);
    const edgeMat = track(new THREE.MeshBasicMaterial({ color: "#14121f" }));
    for (const side of [-1, 1]) {
      const edge = new THREE.Mesh(track(new THREE.PlaneGeometry(0.018, torsoH * 0.92)), edgeMat);
      edge.position.set(side * torsoW * 0.15, torsoY - torsoH * 0.04, frontZ + 0.001);
      root.add(edge);
    }
  } else if (character.top_style === "shirt" || character.top_style === "hoodie" || character.top_style === "tshirt") {
    const buttonGeo = track(new THREE.CircleGeometry(0.032 * k, 16));
    const buttonMat = track(new THREE.MeshBasicMaterial({ color: "#b8a98a" }));
    for (let i = 0; i < 3; i++) {
      const button = new THREE.Mesh(buttonGeo, buttonMat);
      button.position.set(0, torsoY + torsoH * 0.22 - i * 0.16 * k, frontZ + 0.003);
      root.add(button);
    }
  }

  // Arms: shoulder pivots so poses can rotate them.
  const armGeo = track(new THREE.CapsuleGeometry(P.armR * k, P.armL * k, 6, 16));
  const handGeo = track(new THREE.SphereGeometry(P.handR * k, 24, 16));
  const arms: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * (torsoW / 2 + P.armR * k * 0.6), torsoY + torsoH / 2 - 0.16 * k, 0);
    const arm = outlined(armGeo, top);
    arm.position.y = -P.armL * k / 2;
    shoulder.add(arm);
    const hand = outlined(handGeo, skin);
    hand.position.y = -P.armL * k - P.armR * k * 0.6;
    shoulder.add(hand);
    shoulder.rotation.z = side * 0.06;
    shoulder.userData.side = side;
    root.add(shoulder);
    arms.push(shoulder);
  }

  // Neck.
  const neckGeo = track(new THREE.CylinderGeometry(0.13 * hk, 0.13 * hk, P.neckH * k + 0.2, 20));
  const neck = outlined(neckGeo, skin);
  neck.position.y = torsoY + torsoH / 2 + (P.neckH * k) / 2;
  root.add(neck);

  // Head: a slightly wide sphere with the face painted on.
  const headY = torsoY + torsoH / 2 + P.neckH * k + headR * 0.92;
  const head = new THREE.Group();
  head.position.y = headY;
  root.add(head);

  const canvas = document.createElement("canvas");
  canvas.width = FACE_TEXTURE_WIDTH;
  canvas.height = FACE_TEXTURE_HEIGHT;
  const ctx = canvas.getContext("2d")!;
  const faceTexture = track(new THREE.CanvasTexture(canvas));
  faceTexture.colorSpace = THREE.SRGBColorSpace;
  faceTexture.anisotropy = 4;
  const headMat = track(toonMaterial("#ffffff", faceTexture));
  const headGeo = track(new THREE.SphereGeometry(headR, 64, 48));
  const skull = outlined(headGeo, headMat, 0.024);
  skull.scale.set(1.04, 1, 0.92);
  head.add(skull);

  // Ears.
  const earGeo = track(new THREE.SphereGeometry(headR * 0.16, 16, 12));
  for (const side of [-1, 1]) {
    const ear = outlined(earGeo, skin, 0.018);
    ear.scale.set(0.6, 1, 0.8);
    ear.position.set(side * headR * 1.02, -headR * 0.05, 0);
    head.add(ear);
  }

  buildHair(character, head, headR, hair, track);

  let faceKey = "";
  const phase = [...character.id].reduce((h, ch) => h + ch.charCodeAt(0), 0) % 17;
  const torsoBaseY = torso.position.y;
  const headBaseY = head.position.y;

  const rig: CharacterRig = {
    root,
    eyeHeight: headY,
    headCenter: new THREE.Vector3(0, headY, 0),
    setExpression(emotion, mouthOpen = 0, blink = false) {
      // Quantise the mouth so the face is only redrawn when it visibly changes.
      const mouth = Math.round(mouthOpen * 8) / 8;
      const key = `${emotion}|${mouth}|${blink}`;
      if (key === faceKey) return;
      faceKey = key;
      const base: Expression = EXPRESSIONS[emotion] ?? EXPRESSIONS.neutral;
      const expression = { ...base, mouthOpen: Math.max(base.mouthOpen, mouth) };
      if (blink && !base.happyEyes) expression.lid = 1;
      drawFace(ctx, character, expression);
      faceTexture.needsUpdate = true;
    },
    animate(t) {
      const breath = Math.sin((t + phase) * 2.1);
      torso.scale.y = 1 + breath * 0.008;
      torso.position.y = torsoBaseY + breath * 0.004;
      head.position.y = headBaseY + breath * 0.012;
      head.rotation.z = Math.sin((t + phase) * 0.7) * 0.025;
      head.rotation.x = Math.sin((t + phase) * 0.45) * 0.02;
    },
    setPose(action) {
      const [left, right] = arms;
      for (const s of arms) s.rotation.set(0, 0, s.userData.side * 0.06);
      head.rotation.set(0, 0, 0);
      switch (action) {
        case "shrug":
          left.rotation.set(-0.15, 0, -0.55);
          right.rotation.set(-0.15, 0, 0.55);
          break;
        case "wave":
          right.rotation.z = 2.5;
          break;
        case "point":
          right.rotation.set(-1.35, 0, 0.15);
          break;
        case "arms_crossed":
          left.rotation.set(-1.15, 0, 0.95);
          right.rotation.set(-1.0, 0, -0.95);
          break;
        case "look_away":
          head.rotation.y = 0.45;
          break;
        case "hug":
          left.rotation.set(-1.25, 0, 0.35);
          right.rotation.set(-1.25, 0, -0.35);
          break;
      }
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
  rig.setExpression("neutral");
  return rig;
}

function buildHair(
  character: Character,
  head: THREE.Group,
  r: number,
  mat: THREE.Material,
  track: <T extends { dispose(): void }>(x: T) => T,
) {
  const style = character.hair_style;
  if (style === "bald") return;

  const add = (geo: THREE.BufferGeometry, setup: (m: THREE.Mesh) => void, outline = 0.022) => {
    const mesh = outlined(track(geo), mat, outline);
    setup(mesh);
    head.add(mesh);
    return mesh;
  };

  // Cap: the top of a slightly larger sphere, tipped back so the hairline is
  // high at the forehead and low at the nape.
  const capDepth = style === "buzz" ? 0.36 : 0.43;
  add(new THREE.SphereGeometry(r * 1.06, 48, 24, 0, Math.PI * 2, 0, Math.PI * capDepth), (m) => {
    m.scale.set(1.04, 1, 0.94);
    m.rotation.x = -0.28;
    m.position.y = r * 0.02;
  }, style === "buzz" ? 0.012 : 0.022);

  // Side and back hair that frames the face (bob and long styles). A sphere
  // band with the front quarter removed, so the face stays visible.
  const framed = style === "bob" || style === "long_straight" || style === "long_wavy";
  if (framed) {
    const gap = 2.1; // radians of open front
    const phiStart = Math.PI / 2 + gap / 2;
    add(new THREE.SphereGeometry(r * 1.07, 48, 24, phiStart, Math.PI * 2 - gap, 0.1, Math.PI * (style === "bob" ? 0.62 : 0.7)), (m) => {
      m.scale.set(1.05, 1, 0.95);
    });
  }

  if (style === "long_straight" || style === "long_wavy") {
    // Long fall of hair down the back and over the shoulders.
    add(new RoundedBoxGeometry(r * 2.15, r * 2.1, r * 0.5, 3, r * 0.2), (m) => {
      m.position.set(0, -r * 0.95, -r * 0.55);
    });
    for (const side of [-1, 1]) {
      add(new RoundedBoxGeometry(r * 0.34, r * 1.9, r * 0.55, 3, r * 0.15), (m) => {
        m.position.set(side * r * 0.95, -r * 0.85, -r * 0.05);
      });
    }
  }

  if (style === "ponytail") {
    add(new THREE.CapsuleGeometry(r * 0.2, r * 1.1, 6, 12), (m) => {
      m.position.set(0, -r * 0.35, -r * 1.0);
      m.rotation.x = 0.4;
    });
  }

  if (style === "pigtail_buns") {
    for (const side of [-1, 1]) {
      add(new THREE.SphereGeometry(r * 0.3, 24, 16), (m) => {
        m.position.set(side * r * 0.72, r * 0.72, -r * 0.1);
      });
    }
  }

  if (style === "curly") {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      add(new THREE.SphereGeometry(r * 0.32, 16, 12), (m) => {
        m.position.set(Math.cos(a) * r * 0.75, r * 0.55 + Math.sin(a * 2) * r * 0.08, Math.sin(a) * r * 0.65 - r * 0.15);
      });
    }
  }
}
