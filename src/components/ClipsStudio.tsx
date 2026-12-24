"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LEVELS } from "@/lib/clips/levels";
import { LANGUAGES, TARGETS, type Analysis, type Clip, type ClipProject, type Settings, type Transcript } from "@/lib/clips/schema";
import type { ProjectSummary } from "@/lib/clips/store";
import { formatDuration } from "@/lib/story/episodes";
import { STYLES } from "@/clips/style";
import { Brand } from "./Brand";
import { ClipEditor } from "./ClipEditor";
import styles from "./studio.module.css";
import clips from "./clips.module.css";

const TARGET_NAMES: Record<keyof typeof TARGETS, string> = {
  "15-30": "15 to 30 seconds",
  "30-60": "30 to 60 seconds",
  "60-180": "1 to 3 minutes",
  "180-300": "3 to 5 minutes",
};
const RIGHTS: Record<Settings["rights"], string> = {
  unknown: "Not checked yet",
  own: "It is my own video",
  licensed: "I have permission or a licence",
  public_domain: "It is in the public domain",
};
const JSON_HEADERS = { "content-type": "application/json" };

type Busy = "uploading" | "transcribing" | "planning" | null;

interface Open {
  project: ClipProject;
  transcript: Transcript | null;
  analysis: Analysis | null;
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error ?? `Request failed (${response.status}).`);
  return body as T;
}

export function ClipsStudio() {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [open, setOpen] = useState<Open | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const response = await fetch("/api/clips");
    if (response.ok) setProjects((await response.json()).projects);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load from the local API
    void refresh();
  }, [refresh]);

  async function run(kind: Busy, work: () => Promise<void>) {
    setBusy(kind);
    setError(null);
    try {
      await work();
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const load = async (id: string) => {
    const next = await call<Open>(`/api/clips/${id}`);
    setOpen(next);
    setSelected(next.project.clips[0]?.id ?? null);
  };

  const upload = (file: File) =>
    run("uploading", async () => {
      const { project } = await call<{ project: ClipProject }>(`/api/clips?name=${encodeURIComponent(file.name)}`, { method: "POST", body: file });
      await load(project.id);
    });

  // Edits show at once and save behind; the last save wins.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  function patch(changes: { settings?: Partial<Settings>; clips?: Clip[] }) {
    if (!open) return;
    const { project } = open;
    setOpen({ ...open, project: { ...project, settings: { ...project.settings, ...changes.settings }, clips: changes.clips ?? project.clips } });
    queue.current = queue.current.then(() =>
      call(`/api/clips/${project.id}`, { method: "PATCH", headers: JSON_HEADERS, body: JSON.stringify(changes) }).catch((e: Error) => setError(e.message)),
    );
  }

  const project = open?.project;
  const base = project && `/api/clips/${project.id}`;

  const transcribe = (body?: string) =>
    run("transcribing", async () => {
      await queue.current;
      await call(`${base}/transcript`, body === undefined ? { method: "POST" } : { method: "PUT", body });
      await load(project!.id);
    });

  const plan = (body: { mode: "claude" | "basic" } | { mode: "pasted"; text: string }) =>
    run("planning", async () => {
      await queue.current;
      await call(`${base}/plan`, { method: "POST", headers: JSON_HEADERS, body: JSON.stringify(body) });
      await load(project!.id);
    });

  const remove = () => {
    if (!project || !window.confirm(`Delete "${project.title}", its clips and SDF's copy of the video?`)) return;
    void run(null, async () => {
      await call(base!, { method: "DELETE" });
      setOpen(null);
    });
  };

  const clip = project?.clips.find((c) => c.id === selected) ?? null;

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <Brand current="clips" />
        <label className={clips.drop} data-busy={busy === "uploading" || undefined}>
          <strong>{busy === "uploading" ? "Copying the video…" : "Add a video"}</strong>
          <span className={styles.hint}>MP4, MOV, MKV, WebM, MP3, M4A or WAV. It stays on this computer.</span>
          <input
            type="file"
            accept="video/*,audio/*,.mkv,.mov"
            disabled={busy !== null}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void upload(file);
            }}
          />
        </label>
        <nav aria-label="Saved videos" className={styles.library}>
          <h2 className={styles.libraryTitle}>Your videos</h2>
          {projects.length === 0 ? (
            <p className={styles.hint}>Videos you add are listed here.</p>
          ) : (
            <ul>
              {projects.map((p) => (
                <li key={p.id}>
                  <button className={p.id === project?.id ? styles.libraryItemActive : styles.libraryItem} disabled={busy !== null} onClick={() => run(null, () => load(p.id))}>
                    <span>{p.title}</span>
                    <small>
                      {formatDuration(p.seconds)}, {p.clips === 1 ? "1 clip" : `${p.clips} clips`}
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
        {!project || !open ? (
          <section className={styles.empty}>
            <h2>One video in, clips that mean something out.</h2>
            <p>Add a talk, a lesson or a podcast. SDF finds the moments that stand on their own and plans pictures that say the same thing as the words.</p>
          </section>
        ) : (
          <div className={styles.story}>
            <header className={styles.storyHeader}>
              <div>
                <h2 className={styles.storyTitle}>{project.title}</h2>
                <p className={styles.logline}>{project.summary || `${formatDuration(project.source.seconds)}, ${project.source.has_video ? `${project.source.width} × ${project.source.height}` : "sound only"}`}</p>
              </div>
              <button className={styles.quiet} onClick={remove} disabled={busy !== null}>
                Delete
              </button>
            </header>

            <Brief settings={project.settings} source={project.source} onChange={(settings) => patch({ settings })} />
            <Words project={project} transcript={open.transcript} busy={busy} onTranscribe={transcribe} />
            {open.transcript && <Plan key={project.id} project={project} busy={busy} onPlan={plan} onError={setError} />}

            {project.clips.length > 0 && (
              <section aria-labelledby="clips-title">
                <h3 id="clips-title" className={styles.sectionTitle}>
                  Clips
                  <span className={styles.duration}>Scores are editorial opinion, not a forecast of views.</span>
                </h3>
                <ul className={clips.list}>
                  {project.clips.map((c) => (
                    <li key={c.id}>
                      <button className={clips.card} aria-pressed={c.id === clip?.id} onClick={() => setSelected(c.id)}>
                        <span className={clips.score}>{c.total}</span>
                        <span>
                          <strong>{c.title}</strong>
                          <small>
                            {formatDuration(open.transcript!.words[c.end_word].end - open.transcript!.words[c.start_word].start)}, from {formatDuration(open.transcript!.words[c.start_word].start)}
                          </small>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {clip && open.transcript && (
              <ClipEditor
                key={clip.id}
                project={project}
                clip={clip}
                transcript={open.transcript}
                silences={open.analysis?.silences ?? []}
                onChange={(next) => patch({ clips: project.clips.map((c) => (c.id === next.id ? next : c)) })}
                onSettings={(settings) => patch({ settings })}
                beforeRender={() => queue.current}
              />
            )}
          </div>
        )}
      </main>
    </div>
  );
}

function Brief({ settings, source, onChange }: { settings: Settings; source: ClipProject["source"]; onChange: (s: Partial<Settings>) => void }) {
  return (
    <section aria-labelledby="brief-title">
      <h3 id="brief-title" className={styles.sectionTitle}>
        Brief
      </h3>
      <div className={clips.fields}>
        <label className={clips.wide}>
          What should the clips be about?
          <TextField value={settings.topic} maxLength={500} placeholder="Leave empty to let the director find the strongest ideas" onCommit={(topic) => onChange({ topic })} />
        </label>
        <label>
          Spoken language
          <select value={settings.language} onChange={(e) => onChange({ language: e.target.value as Settings["language"] })}>
            {Object.entries(LANGUAGES).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Length of each clip
          <select value={settings.target} onChange={(e) => onChange({ target: e.target.value as Settings["target"] })}>
            {Object.entries(TARGET_NAMES).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Your right to reuse it
          <select value={settings.rights} onChange={(e) => onChange({ rights: e.target.value as Settings["rights"] })}>
            {Object.entries(RIGHTS).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Credit shown on the clip
          <TextField value={settings.credit} maxLength={80} placeholder="Speaker or source, year" onCommit={(credit) => onChange({ credit })} />
        </label>
      </div>
      <fieldset className={clips.levels}>
        <legend className={styles.fieldLabel}>Creativity</legend>
        {LEVELS.map((level, i) => (
          <label key={level.name} title={level.does}>
            <input type="radio" name="level" checked={settings.level === i} onChange={() => onChange({ level: i })} />
            <span>
              <b>{i}</b> {level.name}
            </span>
          </label>
        ))}
        <p className={styles.hint}>{LEVELS[settings.level].does} You can change it at any time; the plan stays the same.</p>
      </fieldset>
      <fieldset className={clips.swatches}>
        <legend className={styles.fieldLabel}>Look</legend>
        {Object.entries(STYLES).map(([id, style]) => (
          <label key={id}>
            <input type="radio" name="style" checked={settings.style === id} onChange={() => onChange({ style: id as Settings["style"] })} />
            <span aria-hidden className={clips.swatch}>
              <i style={{ background: style.paper }} />
              <i style={{ background: style.ink }} />
              <i style={{ background: style.accent }} />
            </span>
            {style.name}
          </label>
        ))}
      </fieldset>
      {source.has_video && source.width > source.height && (
        <p className={styles.hint}>This video is horizontal. Choose what stays in frame under the preview.</p>
      )}
    </section>
  );
}

/** Saves when the field is left, not on every key. */
function TextField({ value, onCommit, ...rest }: { value: string; onCommit: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value">) {
  return <input key={value} type="text" defaultValue={value} onBlur={(e) => e.target.value !== value && onCommit(e.target.value)} {...rest} />;
}

function Words({ project, transcript, busy, onTranscribe }: { project: ClipProject; transcript: Transcript | null; busy: Busy; onTranscribe: (body?: string) => void }) {
  const confirmed = () => project.clips.length === 0 || window.confirm("A new transcript removes the current clips. Continue?");
  return (
    <section aria-labelledby="words-title">
      <h3 id="words-title" className={styles.sectionTitle}>
        Words
        {transcript && <span className={styles.duration}>{transcript.words.length} words</span>}
      </h3>
      <div className={styles.renderRow}>
        <button className={transcript ? styles.quiet : styles.primary} disabled={busy !== null || !project.source.has_audio} onClick={() => confirmed() && onTranscribe()}>
          {busy === "transcribing" ? "Listening…" : transcript ? "Transcribe again" : "Transcribe"}
        </button>
        <label className={clips.fileButton}>
          Import SRT or VTT
          <input
            type="file"
            accept=".srt,.vtt,.json,text/vtt,application/json"
            disabled={busy !== null}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file && confirmed()) onTranscribe(await file.text());
            }}
          />
        </label>
        {transcript && (
          <a className={clips.link} href={`/api/clips/${project.id}/transcript?format=srt`}>
            Download SRT
          </a>
        )}
        {busy === "transcribing" && (
          <span className={styles.hint} role="status">
            Runs on this computer. The first time it also downloads the speech model.
          </span>
        )}
      </div>
      {transcript && (
        <details className={clips.transcript}>
          <summary>Read the transcript</summary>
          <p>{transcript.words.map((w) => w.text).join(" ")}</p>
        </details>
      )}
    </section>
  );
}

function Plan({ project, busy, onPlan, onError }: { project: ClipProject; busy: Busy; onPlan: (b: { mode: "claude" | "basic" } | { mode: "pasted"; text: string }) => void; onError: (m: string) => void }) {
  const [pasting, setPasting] = useState(false);
  const [answer, setAnswer] = useState("");
  const [copied, setCopied] = useState(false);
  const planned = project.clips.length > 0;
  const confirmed = () => !planned || window.confirm("This replaces the current clips and your edits to them. Continue?");

  async function copy() {
    try {
      const { prompt } = await call<{ prompt: string }>(`/api/clips/${project.id}/plan`);
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
    } catch (e) {
      onError((e as Error).message);
    }
  }

  return (
    <section aria-labelledby="plan-title">
      <h3 id="plan-title" className={styles.sectionTitle}>
        Direction
        {project.plan_source && <span className={styles.duration}>{{ claude: "Directed by Claude", pasted: "Directed in a chat", basic: "Basic rules, without AI" }[project.plan_source]}</span>}
      </h3>
      <div className={styles.renderRow}>
        <button className={planned ? styles.quiet : styles.primary} disabled={busy !== null} onClick={() => confirmed() && onPlan({ mode: "claude" })}>
          {busy === "planning" ? "Directing…" : "Direct with Claude"}
        </button>
        <button className={styles.quiet} disabled={busy !== null} aria-expanded={pasting} onClick={() => setPasting(!pasting)}>
          Use a chat instead
        </button>
        <button className={styles.quiet} disabled={busy !== null} onClick={() => confirmed() && onPlan({ mode: "basic" })}>
          Basic rules
        </button>
      </div>
      <p className={clips.note}>Claude needs an API key. A chat works with any assistant you already use. Basic rules only spot keywords.</p>
      {pasting && (
        <div className={clips.paste}>
          <button className={styles.quiet} onClick={copy}>
            {copied ? "Prompt copied" : "Copy the director prompt"}
          </button>
          <label>
            Paste the answer
            <textarea rows={5} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder='{"summary": …, "clips": […]}' />
          </label>
          <button className={styles.primary} disabled={busy !== null || !answer.trim()} onClick={() => confirmed() && onPlan({ mode: "pasted", text: answer })}>
            Use this plan
          </button>
        </div>
      )}
    </section>
  );
}
