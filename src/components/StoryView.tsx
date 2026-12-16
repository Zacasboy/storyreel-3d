"use client";

import { useEffect, useState } from "react";
import { EMOTIONS, type Scene, type Story } from "@/lib/story/schema";
import { estimateSceneSeconds, formatDuration } from "@/lib/story/episodes";
import type { VoiceManifest } from "@/lib/voice/manifest";
import { KOKORO_VOICES } from "@/lib/voice/voices";
import { RenderPanel } from "./RenderPanel";
import { portraitScene, SceneThumb } from "./SceneThumb";
import styles from "./studio.module.css";

const SKY: Record<string, string> = {
  morning: "linear-gradient(180deg, #9fd3f0 0%, #f6e2b8 55%, #3a3f72 56%)",
  day: "linear-gradient(180deg, #7cc4f2 0%, #c9e9ff 55%, #3a3f72 56%)",
  sunset: "linear-gradient(180deg, #4b3f8c 0%, #f59a4a 55%, #2b3060 56%)",
  night: "linear-gradient(180deg, #121433 0%, #2d3170 55%, #1f2246 56%)",
};

interface Props {
  story: Story;
  manifest: VoiceManifest | null;
  voicing: boolean;
  onGenerateVoices: () => void;
  onSave: (changes: Partial<Story>) => Promise<boolean>;
  onDelete: () => Promise<void>;
}

export function StoryView({ story, manifest, voicing, onGenerateVoices, onSave, onDelete }: Props) {
  const clipFor = (sceneId: string, index: number, text: string) => {
    const clip = manifest?.lines.find((l) => l.scene_id === sceneId && l.line_index === index && l.text === text);
    return clip ? `/api/stories/${story.id}/voice/${clip.file}` : null;
  };
  const totalLines = story.scenes.reduce((n, s) => n + s.lines.length, 0);
  const voicedLines = story.scenes.reduce(
    (n, s) => n + s.lines.filter((l, i) => clipFor(s.id, i, l.text)).length,
    0,
  );
  const playScene = (scene: Scene) => {
    const urls = scene.lines.map((l, i) => clipFor(scene.id, i, l.text)).filter((u): u is string => Boolean(u));
    playSequence(urls);
  };

  const [editing, setEditing] = useState<Scene | null>(null);
  const locations = new Map(story.locations.map((l) => [l.id, l]));
  const scenes = new Map(story.scenes.map((s) => [s.id, s]));

  async function saveScene(updated: Scene) {
    const ok = await onSave({ scenes: story.scenes.map((s) => (s.id === updated.id ? updated : s)) });
    if (ok) setEditing(null);
  }

  return (
    <article className={styles.story}>
      <header className={styles.storyHeader}>
        <div>
          <h2 className={styles.storyTitle}>{story.title}</h2>
          <p className={styles.logline}>{story.logline}</p>
        </div>
        <div className={styles.headerActions}>
        <button className={styles.primary} onClick={onGenerateVoices} disabled={voicing}>
          {voicing ? "Recording voices…" : voicedLines === 0 ? "Record voices" : voicedLines < totalLines ? `Record ${totalLines - voicedLines} new lines` : "Voices ready"}
        </button>
        <button
          className={styles.quiet}
          onClick={() => {
            if (window.confirm(`Delete "${story.title}"? This removes the script from this computer.`)) {
              void onDelete();
            }
          }}
        >
          Delete story
        </button>
        </div>
      </header>

      <section aria-labelledby="cast-title">
        <h3 id="cast-title" className={styles.sectionTitle}>
          Cast
        </h3>
        <ul className={styles.cast}>
          {story.characters.map((c) => (
            <li key={c.id} className={styles.castMember}>
              <div className={styles.portrait}>
                <SceneThumb story={story} scene={portraitScene(story, c.id)} className={styles.thumb} />
              </div>
              <div>
                <strong>{c.name}</strong>
                <p>{c.role}</p>
                <p className={styles.voiceNote}>Casting note: {c.voice}</p>
                <label className={styles.voicePick}>
                  Voice
                  <select
                    value={story.voice_cast?.[c.id]?.voice ?? ""}
                    onChange={(e) =>
                      void onSave({
                        voice_cast: {
                          ...story.voice_cast,
                          [c.id]: { voice: e.target.value, speed: story.voice_cast?.[c.id]?.speed ?? 1 },
                        },
                      })
                    }
                  >
                    <option value="" disabled>
                      Chosen when you record
                    </option>
                    {KOKORO_VOICES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {story.episodes.map((episode) => (
        <section key={episode.number} aria-labelledby={`ep-${episode.number}`} className={styles.episode}>
          <h3 id={`ep-${episode.number}`} className={styles.sectionTitle}>
            {story.episodes.length > 1 ? episode.title : "Reel"}
            <span className={styles.duration}>about {formatDuration(episode.estimated_seconds)}</span>
          </h3>
          <ol className={styles.strip}>
            {episode.scene_ids.map((id) => {
              const scene = scenes.get(id);
              if (!scene) return null;
              const location = locations.get(scene.location_id);
              const firstLine = scene.lines[0];
              return (
                <li key={id} className={styles.frameSlot}>
                  <button
                    className={styles.frame}
                    style={{ background: SKY[location?.time_of_day ?? "day"] }}
                    onClick={() => setEditing(scene)}
                    aria-label={`Edit scene ${scene.id} at ${location?.name ?? scene.location_id}`}
                  >
                    <span className={styles.frameMeta}>
                      {location?.name} · {scene.shot.replace("_", " ")}
                    </span>
                    <SceneThumb story={story} scene={scene} className={styles.thumb} />
                    {scene.shot === "phone_screen" && firstLine && (
                      <span className={styles.phone}>
                        <span className={styles.bubble}>{firstLine.text}</span>
                      </span>
                    )}
                    {firstLine && <span className={styles.subtitle}>{firstLine.text}</span>}
                    <span className={styles.frameFoot}>
                      {scene.lines.length} {scene.lines.length === 1 ? "line" : "lines"} · {formatDuration(estimateSceneSeconds(scene))}
                    </span>
                  </button>
                  {scene.lines.some((l, i) => clipFor(scene.id, i, l.text)) && (
                    <button className={styles.play} onClick={() => playScene(scene)} aria-label={`Play scene ${scene.id}`}>
                      ▶
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      ))}

      <RenderPanel story={story} voiced={voicedLines === totalLines && totalLines > 0} />

      <section aria-labelledby="caption-title">
        <h3 id="caption-title" className={styles.sectionTitle}>
          Post caption
        </h3>
        <p className={styles.caption}>{story.caption}</p>
        <p className={styles.hashtags}>{story.hashtags.map((h) => `#${h}`).join(" ")}</p>
      </section>

      {editing && (
        <SceneEditor
          key={editing.id}
          scene={editing}
          speakers={[...story.characters.map((c) => ({ id: c.id, name: c.name })), { id: "narrator", name: "Narrator" }]}
          clipFor={(i, text) => clipFor(editing.id, i, text)}
          onCancel={() => setEditing(null)}
          onSave={saveScene}
        />
      )}
    </article>
  );
}

interface EditorProps {
  scene: Scene;
  clipFor: (index: number, text: string) => string | null;
  speakers: { id: string; name: string }[];
  onCancel: () => void;
  onSave: (scene: Scene) => Promise<void>;
}

function SceneEditor({ scene, speakers, clipFor, onCancel, onSave }: EditorProps) {
  const [draft, setDraft] = useState<Scene>(structuredClone(scene));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  const updateLine = (index: number, patch: Partial<Scene["lines"][number]>) =>
    setDraft((d) => ({ ...d, lines: d.lines.map((l, i) => (i === index ? { ...l, ...patch } : l)) }));

  return (
    <div className={styles.editorBackdrop} role="dialog" aria-modal="true" aria-labelledby="editor-title">
      <form
        className={styles.editor}
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          await onSave({ ...draft, lines: draft.lines.filter((l) => l.text.trim().length > 0) });
          setSaving(false);
        }}
      >
        <h3 id="editor-title">Edit scene {scene.id}</h3>
        <p className={styles.hint}>Each line becomes one subtitle card and one voice clip. Empty lines are removed.</p>
        <ol className={styles.lines}>
          {draft.lines.map((line, i) => (
            <li key={i} className={styles.lineRow}>
              <div className={styles.lineControls}>
                <select
                  aria-label="Speaker"
                  value={line.speaker_id}
                  onChange={(e) => updateLine(i, { speaker_id: e.target.value })}
                >
                  {speakers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Emotion"
                  value={line.emotion}
                  onChange={(e) => updateLine(i, { emotion: e.target.value as (typeof EMOTIONS)[number] })}
                >
                  {EMOTIONS.map((emotion) => (
                    <option key={emotion} value={emotion}>
                      {emotion}
                    </option>
                  ))}
                </select>
                {clipFor(i, line.text) && (
                  <button type="button" className={styles.quiet} onClick={() => playSequence([clipFor(i, line.text)!])}>
                    Play
                  </button>
                )}
              </div>
              <textarea
                aria-label={`Line ${i + 1}`}
                value={line.text}
                rows={2}
                onChange={(e) => updateLine(i, { text: e.target.value })}
              />
            </li>
          ))}
        </ol>
        <div className={styles.editorActions}>
          <button
            type="button"
            className={styles.quiet}
            onClick={() =>
              setDraft((d) => ({
                ...d,
                lines: [
                  ...d.lines,
                  { speaker_id: d.characters_present[0] ?? "narrator", text: "", emotion: "neutral", action: "none" },
                ],
              }))
            }
          >
            Add line
          </button>
          <span className={styles.spacer} />
          <button type="button" className={styles.quiet} onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className={styles.primary} disabled={saving}>
            {saving ? "Saving…" : "Save scene"}
          </button>
        </div>
      </form>
    </div>
  );
}

let current: HTMLAudioElement | null = null;

/** Plays clips one after another, with the same short gap used in the video. */
function playSequence(urls: string[]) {
  current?.pause();
  let index = 0;
  const next = () => {
    if (index >= urls.length) return;
    const audio = new Audio(urls[index++]);
    current = audio;
    audio.onended = () => setTimeout(next, 250);
    void audio.play();
  };
  next();
}
