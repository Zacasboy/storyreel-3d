"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { SAMPLE_STORY } from "@/lib/story/sample";
import { composeScene, FRAME_HEIGHT, FRAME_WIDTH } from "@/render/scene";
import styles from "./lab.module.css";

interface Props {
  sceneId: string;
  lineIndex: number;
  mouthOpen: number;
}

export function SceneLab({ sceneId, lineIndex, mouthOpen }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const story = SAMPLE_STORY;
  const scene = story.scenes.find((s) => s.id === sceneId) ?? story.scenes[0];
  const line = scene.lines[Math.min(lineIndex, scene.lines.length - 1)];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(FRAME_WIDTH, FRAME_HEIGHT, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const composed = composeScene(story, scene);
    composed.showLine(line, mouthOpen);
    renderer.render(composed.scene, composed.camera);
    canvas.dataset.ready = "true";

    return () => {
      composed.dispose();
      renderer.dispose();
    };
  }, [story, scene, line, mouthOpen]);

  return (
    <div className={styles.stage}>
      <div className={styles.frame}>
        <canvas ref={canvasRef} width={FRAME_WIDTH} height={FRAME_HEIGHT} className={styles.canvas} />
        <p className={styles.subtitle}>{line.text}</p>
      </div>
    </div>
  );
}
