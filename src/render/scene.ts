import * as THREE from "three";
import type { Line, Scene, Story } from "@/lib/story/schema";
import { buildCharacter, type CharacterRig } from "./character";
import { buildSet } from "./sets";

/** Output frame: vertical 1080x1920. */
export const FRAME_WIDTH = 1080;
export const FRAME_HEIGHT = 1920;

export interface ComposedScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  rigs: Map<string, CharacterRig>;
  /** Apply one subtitle line: the speaker's face and pose. */
  showLine(line: Line, mouthOpen?: number): void;
  dispose(): void;
}

/**
 * Places the scene's characters on the set and frames the shot.
 * One character stands centre; two stand side by side, slightly turned in.
 */
export function composeScene(story: Story, sceneDef: Scene): ComposedScene {
  const location = story.locations.find((l) => l.id === sceneDef.location_id) ?? story.locations[0];
  const scene = new THREE.Scene();
  const set = buildSet(location);
  scene.add(set.group);
  scene.background = set.background;

  const rigs = new Map<string, CharacterRig>();
  const present = sceneDef.characters_present
    .map((id) => story.characters.find((c) => c.id === id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c))
    .slice(0, 2);

  present.forEach((character, i) => {
    const rig = buildCharacter(character);
    if (present.length === 2) {
      const side = i === 0 ? -1 : 1;
      rig.root.position.x = side * 0.95;
      rig.root.rotation.y = -side * 0.22;
    }
    scene.add(rig.root);
    rigs.set(character.id, rig);
  });

  const camera = new THREE.PerspectiveCamera(30, FRAME_WIDTH / FRAME_HEIGHT, 0.1, 100);
  const tallest = Math.max(...[...rigs.values()].map((r) => r.eyeHeight), 3.5);
  const focus = [...rigs.values()][0];
  const headY = focus ? focus.eyeHeight : tallest;

  switch (sceneDef.shot) {
    case "close_up":
      camera.position.set(0.15, headY + 0.05, 4.9);
      camera.lookAt(0, headY - 0.4, 0);
      break;
    case "wide":
    case "two_shot":
      camera.fov = 32;
      camera.position.set(0, tallest * 0.6, 12.5);
      camera.lookAt(0, tallest * 0.5, 0);
      break;
    case "over_shoulder":
      camera.position.set(1.4, headY + 0.2, 6.5);
      camera.lookAt(-0.2, headY - 1.1, 0);
      break;
    default: // medium
      camera.position.set(0.25, headY + 0.15, 8.6);
      camera.lookAt(0, headY - 0.85, 0);
  }
  camera.updateProjectionMatrix();

  return {
    scene,
    camera,
    rigs,
    showLine(line, mouthOpen = 0) {
      for (const [id, rig] of rigs) {
        const speaking = id === line.speaker_id;
        rig.setExpression(speaking ? line.emotion : "neutral", speaking ? mouthOpen : 0);
        rig.setPose(speaking ? line.action : "none");
      }
    },
    dispose() {
      for (const rig of rigs.values()) rig.dispose();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) {
          o.geometry.dispose();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            (m as THREE.MeshToonMaterial).map?.dispose();
            m.dispose();
          }
        }
      });
    },
  };
}
