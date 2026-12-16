import * as THREE from "three";
import type { Scene, Story } from "@/lib/story/schema";
import { composeScene, FRAME_HEIGHT, FRAME_WIDTH } from "./scene";

/**
 * Renders still previews with one shared WebGL renderer (browsers cap the
 * number of live WebGL contexts, so one canvas per thumbnail would fail).
 * Returns a JPEG data URL of the scene's first line.
 */
let renderer: THREE.WebGLRenderer | null = null;

function sharedRenderer(width: number, height: number): THREE.WebGLRenderer {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
  }
  renderer.setSize(width, height, false);
  return renderer;
}

const cache = new Map<string, string>();

export function renderSceneThumbnail(story: Story, scene: Scene, scale = 0.25): string {
  const key = JSON.stringify([story.characters, story.locations, scene, scale]);
  const hit = cache.get(key);
  if (hit) return hit;
  const r = sharedRenderer(Math.round(FRAME_WIDTH * scale), Math.round(FRAME_HEIGHT * scale));
  const composed = composeScene(story, scene);
  if (scene.lines[0]) composed.showLine(scene.lines[0]);
  r.render(composed.scene, composed.camera);
  const url = r.domElement.toDataURL("image/jpeg", 0.85);
  composed.dispose();
  cache.set(key, url);
  return url;
}
