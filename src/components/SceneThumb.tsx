"use client";

import { useEffect, useState } from "react";
import type { Scene, Story } from "@/lib/story/schema";
import { renderSceneThumbnail } from "@/render/thumbnails";

/** A 3D still of a scene, rendered in the browser after the page paints. */
export function SceneThumb({ story, scene, className }: { story: Story; scene: Scene; className?: string }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Let the page paint first; each render takes a few hundred ms.
    const timer = setTimeout(() => {
      try {
        const url = renderSceneThumbnail(story, scene);
        if (!cancelled) setSrc(url);
      } catch (error) {
        console.error("Could not render scene preview", error);
      }
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [story, scene]);

  if (!src) return null;
  // eslint-disable-next-line @next/next/no-img-element -- data URL rendered in the browser
  return <img src={src} alt="" className={className} />;
}

/** Close-up portrait of one character on the story's first set. */
export function portraitScene(story: Story, characterId: string): Scene {
  return {
    id: `portrait-${characterId}`,
    location_id: story.locations[0]?.id ?? "",
    shot: "close_up",
    characters_present: [characterId],
    lines: [{ speaker_id: characterId, text: "", emotion: "neutral", action: "none" }],
  };
}
