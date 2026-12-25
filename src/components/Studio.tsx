"use client";

import { useCallback, useEffect, useState } from "react";
import type { Story, StoryFormat } from "@/lib/story/schema";
import type { StorySummary } from "@/lib/story/store";
import type { VoiceManifest } from "@/lib/voice/manifest";
import { Brand } from "./Brand";
import { StoryView } from "./StoryView";
import styles from "./studio.module.css";

const EXAMPLE_PROMPT =
  "A famous country singer gave up the stage to raise her daughter. Years later, the daughter finds an old message on her mom's phone from the man who wrote all her songs.";

async function readError(response: Response): Promise<string> {
  const body = await response.json().catch(() => null);
  return body?.error ?? `Request failed (${response.status}).`;
}

export function Studio() {
  const [stories, setStories] = useState<StorySummary[]>([]);
  const [story, setStory] = useState<Story | null>(null);
  const [prompt, setPrompt] = useState("");
  const [format, setFormat] = useState<StoryFormat>("reel");
  const [minutes, setMinutes] = useState(12);
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manifest, setManifest] = useState<VoiceManifest | null>(null);
  const [voicing, setVoicing] = useState(false);

  const refreshList = useCallback(async () => {
    const response = await fetch("/api/stories");
    if (response.ok) setStories((await response.json()).stories);
  }, []);

  useEffect(() => {
    // Initial load of the library from the local API.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refreshList();
  }, [refreshList]);

  async function writeStory(event: React.FormEvent) {
    event.preventDefault();
    setWriting(true);
    setError(null);
    try {
      const response = await fetch("/api/stories", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ prompt, format, targetMinutes: format === "series" ? minutes : undefined }),
      });
      if (!response.ok) throw new Error(await readError(response));
      setStory((await response.json()).story);
      setManifest(null);
      setPrompt("");
      await refreshList();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setWriting(false);
    }
  }

  async function openStory(id: string) {
    setError(null);
    const response = await fetch(`/api/stories/${id}`);
    if (!response.ok) return setError(await readError(response));
    setStory((await response.json()).story);
    const voice = await fetch(`/api/stories/${id}/voice`);
    setManifest(voice.ok ? (await voice.json()).manifest : null);
  }

  async function generateVoices() {
    if (!story) return;
    setVoicing(true);
    setError(null);
    try {
      const response = await fetch(`/api/stories/${story.id}/voice`, { method: "POST" });
      if (!response.ok) throw new Error(await readError(response));
      const body = await response.json();
      setStory(body.story);
      setManifest(body.manifest);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setVoicing(false);
    }
  }

  async function saveStory(changes: Partial<Story>): Promise<boolean> {
    if (!story) return false;
    const { title, logline, caption, hashtags, characters, locations, scenes, voice_cast } = { ...story, ...changes };
    const response = await fetch(`/api/stories/${story.id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title, logline, caption, hashtags, characters, locations, scenes, voice_cast }),
    });
    if (!response.ok) {
      setError(await readError(response));
      return false;
    }
    setError(null);
    setStory((await response.json()).story);
    await refreshList();
    return true;
  }

  async function removeStory() {
    if (!story) return;
    const response = await fetch(`/api/stories/${story.id}`, { method: "DELETE" });
    if (!response.ok) return setError(await readError(response));
    setStory(null);
    setManifest(null);
    await refreshList();
  }

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <Brand current="stories" />

        <form className={styles.newStory} onSubmit={writeStory}>
          <label htmlFor="prompt" className={styles.fieldLabel}>
            Story idea
          </label>
          <textarea
            id="prompt"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={EXAMPLE_PROMPT}
            rows={6}
            required
            minLength={10}
            disabled={writing}
          />

          <fieldset className={styles.formatPicker} disabled={writing}>
            <legend className={styles.fieldLabel}>Length</legend>
            <label className={styles.formatOption}>
              <input type="radio" name="format" checked={format === "reel"} onChange={() => setFormat("reel")} />
              <span>
                <strong>Single reel</strong>
                <small>60 to 90 seconds</small>
              </span>
            </label>
            <label className={styles.formatOption}>
              <input
                type="radio"
                name="format"
                checked={format === "series"}
                onChange={() => setFormat("series")}
              />
              <span>
                <strong>Series</strong>
                <small>Cut into 3 to 5 minute episodes</small>
              </span>
            </label>
            {format === "series" && (
              <label className={styles.minutes}>
                Total length
                <input
                  type="number"
                  min={4}
                  max={30}
                  value={minutes}
                  onChange={(e) => setMinutes(Number(e.target.value))}
                />
                minutes
              </label>
            )}
          </fieldset>

          <button className={styles.primary} type="submit" disabled={writing || prompt.trim().length < 10}>
            {writing ? "Writing the script…" : "Write script"}
          </button>
          {writing && (
            <p className={styles.hint} role="status">
              Claude is writing the story. A reel takes about a minute; a long series can take a few.
            </p>
          )}
        </form>

        <nav aria-label="Saved stories" className={styles.library}>
          <h2 className={styles.libraryTitle}>Your stories</h2>
          {stories.length === 0 ? (
            <p className={styles.hint}>Scripts you write are saved here.</p>
          ) : (
            <ul>
              {stories.map((s) => (
                <li key={s.id}>
                  <button
                    className={s.id === story?.id ? styles.libraryItemActive : styles.libraryItem}
                    onClick={() => openStory(s.id)}
                  >
                    <span>{s.title}</span>
                    <small>
                      {s.format === "reel" ? "Reel" : `${s.episodes} episodes`}
                    </small>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </nav>
      </aside>

      <main className={styles.main}>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        {story ? (
          <StoryView
            story={story}
            manifest={manifest}
            voicing={voicing}
            onGenerateVoices={generateVoices}
            onSave={saveStory}
            onDelete={removeStory}
          />
        ) : (
          <section className={styles.empty}>
            <h2>Start with one sentence.</h2>
            <p>
              Describe a moment, a conflict or a twist. Claude writes the cast, the sets and every subtitle line,
              ready for voice and animation.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
