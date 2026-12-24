"use client";

import { Player, type PlayerRef } from "@remotion/player";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CLIP_HEIGHT, CLIP_WIDTH, ClipVideo, type ClipVideoProps } from "@/clips/ClipVideo";
import { LEVELS, levelOf } from "@/lib/clips/levels";
import { clipWarnings } from "@/lib/clips/plan";
import { BACKGROUNDS, FOOTAGE, MOTIFS, OBJECTS, TEXT_POSITIONS, TRANSITIONS, type Analysis, type Clip, type ClipBeat, type ClipProject, type Settings, type Transcript } from "@/lib/clips/schema";
import { buildClipTimeline, FPS } from "@/lib/clips/timeline";
import { formatDuration } from "@/lib/story/episodes";
import styles from "./studio.module.css";
import clips from "./clips.module.css";

interface Report {
  passed: boolean;
  checks: { name: string; ok: boolean; found: string }[];
  review: string[];
}
interface RenderState {
  status: { state: "rendering" | "done" | "failed"; clip: string | null; progress: number; error: string | null } | null;
  videos: string[];
  reports: Record<string, Report | null>;
}

interface Props {
  project: ClipProject;
  clip: Clip;
  transcript: Transcript;
  silences: Analysis["silences"];
  onChange: (clip: Clip) => void;
  onSettings: (settings: Partial<Settings>) => void;
  /** Resolves when pending edits are saved. */
  beforeRender: () => Promise<unknown>;
}

const label = (value: string) => value.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

export function ClipEditor({ project, clip, transcript, silences, onChange, onSettings, beforeRender }: Props) {
  const player = useRef<PlayerRef>(null);
  const { settings, source } = project;
  const { words } = transcript;

  const timeline = useMemo(
    () => buildClipTimeline({ clip, settings, words, silences, sourceSeconds: source.seconds }),
    [clip, settings, words, silences, source.seconds],
  );
  const inputProps: ClipVideoProps = useMemo(() => {
    const url = `/api/clips/${project.id}/source`;
    return { clip, settings, words, firstWord: 0, silences, source, videoUrl: source.has_video ? url : null, audioUrl: source.has_audio ? url : null, mediaStart: 0 };
  }, [clip, settings, words, silences, source, project.id]);

  const seconds = timeline.durationInFrames / FPS;
  const warnings = clipWarnings(clip, words, settings, seconds);
  const setBeat = (index: number, changes: Partial<ClipBeat>) => onChange({ ...clip, beats: clip.beats.map((b, i) => (i === index ? { ...b, ...changes } : b)) });

  return (
    <section aria-labelledby="clip-title" className={clips.editor}>
      <div className={clips.stage}>
        <Player
          ref={player}
          component={ClipVideo}
          inputProps={inputProps}
          durationInFrames={timeline.durationInFrames}
          fps={FPS}
          compositionWidth={CLIP_WIDTH}
          compositionHeight={CLIP_HEIGHT}
          controls
          acknowledgeRemotionLicense
          style={{ width: "100%", aspectRatio: "9 / 16", borderRadius: 14, overflow: "hidden" }}
        />
        {source.has_video && <Framing settings={settings} horizontal={source.width > source.height} onChange={onSettings} />}
      </div>

      <div className={clips.details}>
        <h3 id="clip-title" className={styles.storyTitle}>
          {clip.title}
        </h3>
        <p className={styles.logline}>{clip.reason}</p>
        <p className={styles.hint}>
          {formatDuration(seconds)} long
          {timeline.trimmed > 0 && `, ${timeline.trimmed.toFixed(1)} s of pauses taken out`}. Scores: {Object.entries(clip.scores).map(([k, v]) => `${k} ${Math.round(v)}`).join(", ")}.
        </p>
        {warnings.length > 0 && (
          <ul className={clips.warnings} aria-label="Check before publishing">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        )}
        <div className={styles.renderRow}>
          <label className={clips.inline}>
            Creativity for this clip
            <LevelSelect value={clip.level} inherited={settings.level} onChange={(level) => onChange({ ...clip, level })} />
          </label>
          <label className={clips.inline}>
            <input type="checkbox" checked={settings.cut_pauses} onChange={(e) => onSettings({ cut_pauses: e.target.checked })} />
            Take out empty pauses
          </label>
        </div>

        <Render project={project} clip={clip} beforeRender={beforeRender} />

        <h4 className={styles.sectionTitle}>Storyboard</h4>
        <ol className={clips.beats}>
          {clip.beats.map((beat, i) => {
            const level = levelOf(settings, clip, beat);
            return (
              <li key={beat.start_word}>
                <button className={clips.beatText} onClick={() => player.current?.seekTo(timeline.beats[i].from + Math.min(20, timeline.beats[i].frames - 1))} title="Show this moment">
                  <small>{formatDuration(timeline.beats[i].from / FPS)}</small>
                  <span>
                    {words.slice(beat.start_word, beat.end_word + 1).map((w, k) => {
                      const weight = beat.emphasis.find((e) => e.word === beat.start_word + k)?.weight;
                      return (
                        <span key={k} data-weight={weight}>
                          {w.text}{" "}
                        </span>
                      );
                    })}
                  </span>
                </button>
                <p className={styles.hint}>
                  {beat.concept}. {beat.reason}
                  {beat.asset_wish && ` Would be better with: ${beat.asset_wish}`}
                </p>
                <details>
                  <summary>Change the picture</summary>
                  <div className={clips.controls}>
                    <Pick name="Illustration" value={beat.motif} options={MOTIFS} onChange={(motif) => setBeat(i, { motif })} />
                    <Pick name="Object" value={beat.object} options={OBJECTS} onChange={(object) => setBeat(i, { object })} />
                    <Pick name="Speaker" value={beat.footage} options={FOOTAGE} onChange={(footage) => setBeat(i, { footage })} />
                    <Pick name="Page" value={beat.background} options={BACKGROUNDS} onChange={(background) => setBeat(i, { background })} />
                    <Pick name="Text" value={beat.text_position} options={TEXT_POSITIONS} onChange={(text_position) => setBeat(i, { text_position })} />
                    <Pick name="Comes in with" value={beat.transition} options={TRANSITIONS} onChange={(transition) => setBeat(i, { transition })} />
                    <label>
                      Creativity
                      <LevelSelect value={beat.level} inherited={clip.level ?? settings.level} onChange={(next) => setBeat(i, { level: next })} />
                    </label>
                    <label className={clips.inline}>
                      <input type="checkbox" checked={beat.hold_pause_after} onChange={(e) => setBeat(i, { hold_pause_after: e.target.checked })} />
                      Keep the pause after
                    </label>
                  </div>
                  {level < 4 && beat.motif !== "none" && <p className={styles.hint}>Most illustrations appear from level 4. This moment is at level {level}.</p>}
                </details>
              </li>
            );
          })}
        </ol>

        <h4 className={styles.sectionTitle}>Post</h4>
        <p className={styles.caption}>{clip.caption}</p>
        {clip.hashtags.length > 0 && <p className={styles.hashtags}>{clip.hashtags.map((h) => `#${h.replace(/^#/, "")}`).join(" ")}</p>}
      </div>
    </section>
  );
}

function Pick<T extends string>({ name, value, options, onChange }: { name: string; value: T; options: readonly T[]; onChange: (v: T) => void }) {
  return (
    <label>
      {name}
      <select value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o} value={o}>
            {label(o)}
          </option>
        ))}
      </select>
    </label>
  );
}

function LevelSelect({ value, inherited, onChange }: { value: number | null; inherited: number; onChange: (v: number | null) => void }) {
  return (
    <select value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}>
      <option value="">Same as above ({LEVELS[inherited].name})</option>
      {LEVELS.map((l, i) => (
        <option key={l.name} value={i}>
          {i} {l.name}
        </option>
      ))}
    </select>
  );
}

function Framing({ settings, horizontal, onChange }: { settings: Settings; horizontal: boolean; onChange: (s: Partial<Settings>) => void }) {
  const slider = (name: string, key: "focus_x" | "focus_y" | "zoom", min: number, max: number) => (
    <label>
      {name}
      <input type="range" min={min} max={max} step={0.01} value={settings[key]} onChange={(e) => onChange({ [key]: Number(e.target.value) })} />
    </label>
  );
  return (
    <fieldset className={clips.framing}>
      <legend className={styles.fieldLabel}>Framing</legend>
      {horizontal && (
        <label className={clips.inline}>
          <input type="checkbox" checked={settings.framing === "fit"} onChange={(e) => onChange({ framing: e.target.checked ? "fit" : "crop" })} />
          Show the whole picture
        </label>
      )}
      {slider("Left to right", "focus_x", 0, 1)}
      {slider("Top to bottom", "focus_y", 0, 1)}
      {slider("Zoom", "zoom", 1, 4)}
    </fieldset>
  );
}

function Render({ project, clip, beforeRender }: { project: ClipProject; clip: Clip; beforeRender: () => Promise<unknown> }) {
  const [state, setState] = useState<RenderState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const base = `/api/clips/${project.id}/render`;

  const refresh = useCallback(async () => {
    const response = await fetch(base);
    if (response.ok) setState(await response.json());
  }, [base]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load once per project
    void refresh();
  }, [refresh]);

  const rendering = state?.status?.state === "rendering";
  useEffect(() => {
    if (!rendering) return;
    const timer = setInterval(() => void refresh().then(() => setVersion((v) => v + 1)), 2000);
    return () => clearInterval(timer);
  }, [rendering, refresh]);

  async function start(draft: boolean) {
    setError(null);
    await beforeRender();
    const response = await fetch(base, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ clip: clip.id, draft }) });
    if (!response.ok) return setError((await response.json().catch(() => null))?.error ?? "Could not start the render.");
    await refresh();
  }

  const done = state?.videos.includes(clip.id) && !(rendering && state.status?.clip === clip.id);
  const report = state?.reports[clip.id];
  return (
    <div className={clips.render}>
      <div className={styles.renderRow}>
        <button className={styles.primary} disabled={rendering} onClick={() => start(false)}>
          {rendering ? `Rendering ${Math.round((state?.status?.progress ?? 0) * 100)}%` : "Render video"}
        </button>
        <button className={styles.quiet} disabled={rendering} onClick={() => start(true)}>
          Quick draft
        </button>
        {state?.status?.state === "failed" && <span className={styles.errorInline}>Render failed: {state.status.error}</span>}
        {error && <span className={styles.errorInline}>{error}</span>}
      </div>
      {done && (
        <div className={clips.result}>
          <video controls preload="metadata" src={`${base}/${clip.id}.mp4?v=${version}`} poster={`${base}/${clip.id}.jpg?v=${version}`} />
          <div>
            <p>
              <a href={`${base}/${clip.id}.mp4`} download>
                Download video
              </a>
              <a href={`${base}/${clip.id}.srt`} download>
                Subtitles
              </a>
            </p>
            {report && (
              <>
                <p>{report.passed ? "All file checks passed." : "Some file checks failed:"}</p>
                <ul>
                  {report.checks
                    .filter((c) => !c.ok)
                    .map((c) => (
                      <li key={c.name}>
                        {c.name}: {c.found}
                      </li>
                    ))}
                  {report.review.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
