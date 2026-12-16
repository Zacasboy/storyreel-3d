import * as THREE from "three";
import type { Location } from "@/lib/story/schema";
import { inkEdges, toonMaterial } from "./toon";

/**
 * Sets are simple boxes with flat colours and thin ink edges: a back wall,
 * side wall, wooden floor and a few props. The character stands around the
 * origin, facing +Z; the camera looks from +Z.
 */

interface Palette {
  wall: string;
  sideWall: string;
  floor: string;
  trim: string;
  accent: string;
}

const PALETTES: Record<Location["kind"], Palette> = {
  living_room: { wall: "#8c7559", sideWall: "#7a6650", floor: "#7a4a2e", trim: "#8e8fae", accent: "#2c3f7a" },
  kitchen: { wall: "#c9b48a", sideWall: "#b49f78", floor: "#8a5a38", trim: "#e8e2d4", accent: "#3e6f8f" },
  bedroom: { wall: "#7f8bb0", sideWall: "#6d789d", floor: "#7a4a2e", trim: "#d9d4e6", accent: "#b0506a" },
  street: { wall: "#9aa7b8", sideWall: "#8794a6", floor: "#5a5d66", trim: "#c8ccd4", accent: "#2f5a3a" },
  music_studio: { wall: "#2b2a3d", sideWall: "#232235", floor: "#3a2d2a", trim: "#4a4866", accent: "#1d1c2c" },
  office: { wall: "#b8b9b2", sideWall: "#a5a69f", floor: "#6b6e78", trim: "#e3e3dc", accent: "#3b4f6e" },
  car: { wall: "#3a3d4a", sideWall: "#2f323d", floor: "#25262e", trim: "#55596a", accent: "#1c1d24" },
  park: { wall: "#7fb2d9", sideWall: "#6aa1c9", floor: "#4f7d3a", trim: "#a8cfe8", accent: "#2f5a2c" },
  school: { wall: "#c7c09a", sideWall: "#b4ad88", floor: "#8a6a48", trim: "#e9e4cc", accent: "#2f5c3c" },
  cafe: { wall: "#a8704f", sideWall: "#955f42", floor: "#5a3a28", trim: "#e7d2b0", accent: "#3a5a4a" },
};

const LIGHT: Record<Location["time_of_day"], { key: string; keyI: number; fill: string; fillI: number; bg: string }> = {
  morning: { key: "#fff1dc", keyI: 2.2, fill: "#cfe0ff", fillI: 1.4, bg: "#f6e2b8" },
  day: { key: "#ffffff", keyI: 2.4, fill: "#dfe9ff", fillI: 1.5, bg: "#c9e9ff" },
  sunset: { key: "#ffc58f", keyI: 2.1, fill: "#8f86c9", fillI: 1.3, bg: "#f59a4a" },
  night: { key: "#ffd9a8", keyI: 1.8, fill: "#6a70b8", fillI: 1.2, bg: "#1a1d40" },
};

function plankTexture(base: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  const color = new THREE.Color(base);
  ctx.fillStyle = `#${color.getHexString()}`;
  ctx.fillRect(0, 0, 512, 512);
  const plankH = 64;
  for (let row = 0; row < 512 / plankH; row++) {
    const tone = color.clone().offsetHSL(0, 0, (Math.sin(row * 12.9) * 0.5 + 0.5) * 0.05 - 0.025);
    ctx.fillStyle = `#${tone.getHexString()}`;
    ctx.fillRect(0, row * plankH, 512, plankH);
    ctx.fillStyle = "rgba(30, 14, 8, 0.55)";
    ctx.fillRect(0, row * plankH, 512, 3);
    const seam = ((row * 197) % 512) + 40;
    ctx.fillRect(seam % 512, row * plankH, 3, plankH);
    // knots
    ctx.fillStyle = "rgba(30, 14, 8, 0.35)";
    ctx.beginPath();
    ctx.ellipse((row * 331) % 512, row * plankH + plankH / 2, 5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(7, 7);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function box(w: number, h: number, d: number, color: THREE.ColorRepresentation, edges = 0.55): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toonMaterial(color));
  return edges > 0 ? inkEdges(mesh, edges) : mesh;
}

export interface BuiltSet {
  group: THREE.Group;
  background: THREE.Color;
}

export function buildSet(location: Location): BuiltSet {
  const p = PALETTES[location.kind] ?? PALETTES.living_room;
  const light = LIGHT[location.time_of_day] ?? LIGHT.day;
  const group = new THREE.Group();
  const outdoor = location.kind === "street" || location.kind === "park";

  // Floor.
  const floorMat = toonMaterial("#ffffff", outdoor ? undefined : plankTexture(p.floor));
  if (outdoor) floorMat.color.set(p.floor);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), floorMat);
  floor.rotation.x = -Math.PI / 2;
  group.add(floor);

  if (!outdoor) {
    // Back wall and a side wall at an angle, so the room reads as a corner.
    const back = box(30, 12, 0.3, p.wall, 0);
    back.position.set(0, 6, -3.2);
    group.add(back);
    const side = box(0.3, 12, 12, p.sideWall, 0);
    side.position.set(-5.2, 6, 2.5);
    group.add(side);
    const skirting = box(30, 0.18, 0.06, p.trim, 0.4);
    skirting.position.set(0, 0.09, -3.02);
    group.add(skirting);

    // Door behind the character, slightly off-centre: frame plus dark opening.
    const doorX = -0.6;
    const opening = box(2.0, 4.6, 0.05, "#15142a", 0);
    opening.position.set(doorX, 2.3, -3.03);
    group.add(opening);
    for (const sx of [-1, 1]) {
      const jamb = box(0.22, 4.85, 0.16, p.trim);
      jamb.position.set(doorX + sx * 1.1, 2.42, -2.98);
      group.add(jamb);
    }
    const lintel = box(2.42, 0.24, 0.16, p.trim);
    lintel.position.set(doorX, 4.85, -2.98);
    group.add(lintel);

    // Low cabinet on the right with a lighter top.
    const cabinet = box(2.6, 1.9, 1.1, p.accent);
    cabinet.position.set(3.2, 0.95, -2.3);
    group.add(cabinet);
    const top = box(2.75, 0.12, 1.25, "#8d93ad");
    top.position.set(3.2, 1.96, -2.3);
    group.add(top);
    for (const dx of [-0.62, 0.62]) {
      const panel = box(1.05, 1.5, 0.02, new THREE.Color(p.accent).offsetHSL(0, 0, -0.04), 0.5);
      panel.position.set(3.2 + dx, 0.95, -1.74);
      group.add(panel);
    }

    // Floor lamp on the left with a warm shade.
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 4, 12), toonMaterial("#2a2730"));
    pole.position.set(-3.6, 2, -2.2);
    group.add(pole);
    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.7, 0.8, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: "#f3d79a", side: THREE.DoubleSide }),
    );
    shade.position.set(-3.6, 4.1, -2.2);
    group.add(shade);

    if (location.time_of_day === "sunset" || location.time_of_day === "night" || location.kind === "music_studio") {
      // A window strip on the back wall showing the sky.
      const sky = new THREE.Mesh(
        new THREE.PlaneGeometry(3.2, 1.6),
        new THREE.MeshBasicMaterial({ color: light.bg }),
      );
      sky.position.set(2.2, 4.9, -3.03);
      group.add(sky);
    }
  } else {
    const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(60, 30), new THREE.MeshBasicMaterial({ color: light.bg }));
    backdrop.position.set(0, 10, -12);
    group.add(backdrop);
  }

  // Lighting: soft key from the front-left, cool fill, plus ambient so
  // shadows stay coloured rather than black.
  group.add(new THREE.AmbientLight("#ffffff", 0.9));
  group.add(new THREE.HemisphereLight(light.fill, "#4a3020", light.fillI * 0.6));
  const key = new THREE.DirectionalLight(light.key, light.keyI);
  key.position.set(-4, 7, 8);
  group.add(key);

  return { group, background: new THREE.Color(outdoor ? light.bg : p.wall) };
}
