import { describe, expect, it } from "vitest";
import { basicPlan } from "../basic";
import { numberedTranscript, pastablePrompt } from "../director";
import { applyLevel } from "../levels";
import { findPlanProblems, normalizeBeats, parsePastedPlan, PlanError, SCORE_WEIGHTS, toClips, totalScore } from "../plan";
import { ClipPlanSchema, DEFAULT_SETTINGS, type Beat, type ClipBeat, type ClipPlan, type Settings, type Transcript, type Word } from "../schema";
import { buildClipTimeline, FPS } from "../timeline";
import { parseTranscript, sentences, tidy, toCues, toSrt, TranscriptError, toVtt } from "../transcript";

/** Half a second per word, plus a pause after the words listed. */
function speak(text: string, pauses: Record<number, number> = {}): Transcript {
  let t = 1;
  const words: Word[] = text.split(" ").map((word, i) => {
    const w = { text: word, start: t, end: t + 0.45 };
    t += 0.5 + (pauses[i] ?? 0);
    return w;
  });
  return { language: "pt", backend: "json", word_timing: true, words };
}

const settings: Settings = { ...DEFAULT_SETTINGS, target: "15-30" };
const TALK = speak(
  "Toda a gente falha muitas vezes. Eu perdi o primeiro emprego aos vinte anos. Depois aprendi uma coisa importante. " +
    "O tempo ensina mais do que a pressa. Quem tenta de novo consegue chegar lá. E isso muda tudo na vida.",
);

const beat = (start_word: number, end_word: number, extra: Partial<Beat> = {}): Beat => ({
  start_word,
  end_word,
  role: "hook",
  tone: "neutral",
  concept: "",
  reason: "",
  background: "ink",
  footage: "hidden",
  motif: "none",
  object: "ball",
  text_position: "top",
  emphasis: [],
  ghost_word: false,
  camera: "push_in",
  transition: "slide",
  hold_pause_after: false,
  asset_wish: null,
  ...extra,
});

const planOf = (start_word: number, end_word: number, beats: Beat[]): ClipPlan => ({
  summary: "",
  clips: [
    {
      title: "T",
      topic: "",
      start_word,
      end_word,
      scores: { clarity: 80, standalone: 80, educational: 80, retention: 80, opening: 80, visual: 80 },
      reason: "",
      context_warning: null,
      caption: "",
      hashtags: [],
      beats,
    },
  ],
});

describe("transcripts", () => {
  it("reads SRT with tags and Windows line ends, and spreads the time over the words", () => {
    const t = parseTranscript("\uFEFF1\r\n00:00:01,000 --> 00:00:03,000\r\n<i>Olá a todos.</i>\r\n\r\n2\r\n00:00:03,500 --> 00:00:04,000\r\nBom dia\r\n", "pt");
    expect(t.words.map((w) => w.text)).toEqual(["Olá", "a", "todos.", "Bom", "dia"]);
    expect(t.words[0].start).toBe(1);
    expect(t.words[2].end).toBe(3);
    expect(t.word_timing).toBe(false);
  });

  it("reads VTT times without hours", () => {
    const t = parseTranscript("WEBVTT\n\n00:01.500 --> 00:02.500 align:start\nHello there", "en");
    expect(t.backend).toBe("vtt");
    expect(t.words[0].start).toBe(1.5);
  });

  it("rejects text with no times and broken JSON", () => {
    expect(() => parseTranscript("just some words", "en")).toThrow(TranscriptError);
    expect(() => parseTranscript("{nope", "en")).toThrow(TranscriptError);
    expect(() => parseTranscript('{"words": []}', "en")).toThrow(TranscriptError);
  });

  it("puts words in order without overlaps", () => {
    const words = tidy([
      { text: "b", start: 1, end: 2 },
      { text: " a ", start: 0, end: 1.2 },
      { text: " ", start: 3, end: 4 },
    ]);
    expect(words.map((w) => w.text)).toEqual(["a", "b"]);
    expect(words[1].start).toBeGreaterThanOrEqual(words[0].end);
  });

  it("writes SRT and VTT that read back the same", () => {
    const cues = toCues(TALK.words);
    expect(cues.map((c) => c.text).join(" ")).toBe(TALK.words.map((w) => w.text).join(" "));
    for (const text of [toSrt(cues), toVtt(cues)]) {
      expect(parseTranscript(text, "pt").words).toHaveLength(TALK.words.length);
    }
    expect(toSrt([{ text: "x", start: 3661.5, end: 3662 }])).toContain("01:01:01,500 --> 01:01:02,000");
  });

  it("finds sentences at punctuation and at long gaps", () => {
    const t = speak("Um dois três. Quatro cinco", { 3: 2 });
    expect(sentences(t.words)).toEqual([
      { start: 0, end: 2 },
      { start: 3, end: 3 },
      { start: 4, end: 4 },
    ]);
  });
});

describe("plans", () => {
  it("weighs scores with weights that add up to 1", () => {
    expect(Object.values(SCORE_WEIGHTS).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    expect(totalScore({ clarity: 100, standalone: 100, educational: 100, retention: 100, opening: 100, visual: 0 })).toBe(90);
  });

  it("accepts an answer wrapped in chat text and explains a wrong one", () => {
    const plan = planOf(0, 5, [beat(0, 5)]);
    expect(parsePastedPlan(`Here you go:\n\`\`\`json\n${JSON.stringify(plan)}\n\`\`\`\nEnjoy!`)).toEqual(plan);
    expect(() => parsePastedPlan("sorry")).toThrow(PlanError);
    expect(() => parsePastedPlan('{"summary": 1, "clips": []}')).toThrow(/summary/);
    const strange = { ...plan, clips: [{ ...plan.clips[0], beats: [{ ...beat(0, 5), motif: "explosion" }] }] };
    expect(() => parsePastedPlan(JSON.stringify(strange))).toThrow(/motif/);
  });

  it("reports clips that break a sentence or leave the transcript", () => {
    expect(findPlanProblems(planOf(0, 5, [beat(0, 5)]), TALK.words)).toEqual([]);
    expect(findPlanProblems(planOf(2, 5, [beat(2, 5)]), TALK.words)[0]).toMatch(/starts in the middle/);
    expect(findPlanProblems(planOf(0, 3, [beat(0, 3)]), TALK.words)[0]).toMatch(/ends in the middle/);
    expect(findPlanProblems(planOf(0, 999, [beat(0, 999)]), TALK.words)[0]).toMatch(/transcript has words/);
    expect(findPlanProblems(planOf(0, 5, [beat(3, 5), beat(0, 2)]), TALK.words)[0]).toMatch(/out of order/);
  });

  it("closes gaps between beats and drops emphasis that points elsewhere", () => {
    const beats = normalizeBeats({ start_word: 0, end_word: 9 }, [beat(1, 2, { emphasis: [{ word: 1, weight: "hero" }, { word: 8, weight: "strong" }] }), beat(5, 7)]);
    expect(beats.map((b) => [b.start_word, b.end_word])).toEqual([
      [0, 4],
      [5, 9],
    ]);
    expect(beats[0].emphasis).toEqual([{ word: 1, weight: "hero" }]);
  });
});

describe("director prompt", () => {
  it("numbers every word and mentions pauses", () => {
    const text = numberedTranscript(speak("Olá mundo. Tudo bem?", { 1: 0.95 }));
    expect(text.split("\n")).toHaveLength(2);
    expect(text).toContain("0:Olá 1:mundo. (pause 1.0s)");
    expect(text).toContain("3:bem?");
  });

  it("makes a self-contained prompt for a chat", () => {
    const prompt = pastablePrompt({ transcript: TALK, settings: { ...settings, topic: "persistência" }, analysis: { silences: [], shots: [2] }, seconds: 30 });
    expect(prompt).toContain("persistência");
    expect(prompt).toContain("Never change a word");
    expect(prompt).toContain('"lights_out"');
  });
});

describe("basic rules", () => {
  it("makes a valid plan of whole sentences", () => {
    const plan = basicPlan(TALK, settings);
    expect(ClipPlanSchema.safeParse(plan).success).toBe(true);
    expect(findPlanProblems(plan, TALK.words)).toEqual([]);
    const motifs = plan.clips.flatMap((c) => c.beats.map((b) => b.motif));
    expect(motifs).toContain("miss");
    for (const clip of toClips(plan.clips)) {
      expect(clip.beats[0].start_word).toBe(clip.start_word);
      expect(clip.beats.at(-1)!.end_word).toBe(clip.end_word);
    }
  });

  it("never returns overlapping clips and copes with very short speech", () => {
    const long = speak(Array.from({ length: 30 }, (_, i) => `Frase número ${i} sobre o tempo.`).join(" "));
    const clips = basicPlan(long, settings).clips.sort((a, b) => a.start_word - b.start_word);
    expect(clips.length).toBeGreaterThan(1);
    for (let i = 1; i < clips.length; i++) expect(clips[i].start_word).toBeGreaterThan(clips[i - 1].end_word);
    expect(basicPlan(speak("Olá."), settings).clips).toHaveLength(1);
  });

  it("survives one endless sentence", () => {
    const endless = speak(Array.from({ length: 200 }, () => "palavra").join(" "));
    expect(basicPlan(endless, settings).clips).toHaveLength(1);
  });
});

describe("creativity levels", () => {
  const planned: ClipBeat = { ...beat(0, 1, { motif: "miss", ghost_word: true }), level: null };
  it("goes from the bare cut to a full redraw", () => {
    expect(applyLevel(planned, 0)).toMatchObject({ text: "none", footage: "full", motif: "none", transition: "cut", camera: "still" });
    expect(applyLevel(planned, 1).text).toBe("subtitles");
    expect(applyLevel(planned, 2)).toMatchObject({ text: "highlighted", camera: "push_in" });
    expect(applyLevel(planned, 3)).toMatchObject({ text: "typography", footage: "framed", motif: "none" });
    expect(applyLevel(planned, 4)).toMatchObject({ footage: "hidden", motif: "miss" });
    expect(applyLevel({ ...planned, footage: "full" }, 5).footage).toBe("hidden");
    expect(applyLevel({ ...planned, footage: "full", motif: "none" }, 5).footage).toBe("full");
  });

  it("keeps word effects at level 3", () => {
    expect(applyLevel({ ...planned, motif: "slice" }, 3)).toMatchObject({ motif: "slice", footage: "hidden" });
  });
});

describe("clip timeline", () => {
  // "Eu tentei. | (2 s pause) | E depois consegui."
  const talk = speak("Antes disto. Eu tentei. E depois consegui. Fim.", { 3: 2 });
  const silences = [{ start: talk.words[3].end + 0.05, end: talk.words[4].start - 0.05 }];
  const clipWith = (hold: boolean) => toClips(planOf(2, 6, [beat(2, 3, { hold_pause_after: hold }), beat(4, 6, { emphasis: [{ word: 6, weight: "hero" }] })]).clips)[0];
  const build = (hold: boolean, extra: Partial<Settings> = {}) =>
    buildClipTimeline({ clip: clipWith(hold), settings: { ...settings, ...extra }, words: talk.words, silences, sourceSeconds: 60 });

  it("takes out an empty pause and keeps sound, words and beats aligned", () => {
    const t = build(false);
    expect(t.pieces).toHaveLength(2);
    expect(t.trimmed).toBeGreaterThan(1.5);
    expect(t.pieces.reduce((n, p) => n + p.frames, 0)).toBe(t.durationInFrames);
    // The word plays exactly where its sound does.
    const word = t.beats[1].words[0];
    const piece = t.pieces[1];
    expect((word.from - piece.from) / FPS + piece.source).toBeCloseTo(talk.words[4].start, 1);
    expect(t.beats[0].from).toBe(0);
    expect(t.beats[1].from).toBe(t.beats[0].frames);
    expect(t.beats[1].from + t.beats[1].frames).toBe(t.durationInFrames);
  });

  it("keeps the pause when it means something, when asked, or at level 0", () => {
    for (const t of [build(true), build(false, { cut_pauses: false }), build(false, { level: 0 })]) {
      expect(t.pieces).toHaveLength(1);
      expect(t.trimmed).toBe(0);
    }
  });

  it("never lets neighbouring words into the clip", () => {
    const t = build(false);
    expect(t.pieces[0].source).toBeGreaterThanOrEqual(talk.words[1].end);
    const last = t.pieces.at(-1)!;
    expect(last.source + last.frames / FPS).toBeLessThanOrEqual(talk.words[7].start + 1 / FPS);
    expect(t.cues.map((c) => c.text).join(" ")).toBe("Eu tentei. E depois consegui.");
  });

  it("gives the same result from a slice of the transcript", () => {
    const clip = clipWith(false);
    const slice = buildClipTimeline({ clip, settings, words: talk.words.slice(1, 8), firstWord: 1, silences, sourceSeconds: 60 });
    expect(slice).toEqual(buildClipTimeline({ clip, settings, words: talk.words, silences, sourceSeconds: 60 }));
  });
});
