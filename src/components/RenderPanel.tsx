"use client";

import { useCallback, useEffect, useState } from "react";
import type { Story } from "@/lib/story/schema";
import styles from "./studio.module.css";

interface RenderStatus {
  state: "rendering" | "done" | "failed";
  current: number | null;
  progress: number;
  error: string | null;
}

/** Starts the MP4 render and shows progress, then the finished episodes. */
export function RenderPanel({ story, voiced }: { story: Story; voiced: boolean }) {
  const [status, setStatus] = useState<RenderStatus | null>(null);
  const [videos, setVideos] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const refresh = useCallback(async () => {
    const response = await fetch(`/api/stories/${story.id}/render`);
    if (!response.ok) return;
    const body = await response.json();
    setStatus(body.status);
    setVideos(body.videos);
  }, [story.id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load once per story
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (status?.state !== "rendering") return;
    const timer = setInterval(() => {
      void refresh().then(() => setVersion((v) => v + 1));
    }, 3000);
    return () => clearInterval(timer);
  }, [status?.state, refresh]);

  async function start() {
    setError(null);
    const response = await fetch(`/api/stories/${story.id}/render`, { method: "POST" });
    if (!response.ok) {
      setError((await response.json().catch(() => null))?.error ?? "Could not start the render.");
      return;
    }
    setStatus({ state: "rendering", current: null, progress: 0, error: null });
  }

  const rendering = status?.state === "rendering";
  return (
    <section aria-labelledby="video-title">
      <h3 id="video-title" className={styles.sectionTitle}>
        Video
      </h3>
      <div className={styles.renderRow}>
        <button className={styles.primary} onClick={start} disabled={rendering}>
          {rendering ? "Rendering…" : videos.length ? "Render again" : "Render video"}
        </button>
        {!voiced && <span className={styles.hint}>Record voices first, or the video will be silent.</span>}
        {rendering && (
          <span className={styles.hint} role="status">
            {status?.current ? `Episode ${status.current}: ${Math.round((status.progress ?? 0) * 100)}%` : "Preparing…"} You
            can keep editing; this runs in the background.
          </span>
        )}
        {status?.state === "failed" && <span className={styles.errorInline}>Render failed: {status.error}</span>}
        {error && <span className={styles.errorInline}>{error}</span>}
      </div>
      {videos.length > 0 && !rendering && (
        <ul className={styles.videos}>
          {videos.map((file) => {
            const base = `/api/stories/${story.id}/render/${file}`;
            return (
              <li key={file}>
                <video
                  controls
                  preload="metadata"
                  src={`${base}?v=${version}`}
                  poster={`${base.replace(".mp4", ".jpg")}?v=${version}`}
                />
                <a href={base} download>
                  Download {file}
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
