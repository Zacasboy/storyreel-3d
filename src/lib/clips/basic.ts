import { TARGETS, type Beat, type ClipPlan, type PlannedClip, type Settings, type Transcript, type Word } from "./schema";
import { sentences, textOf } from "./transcript";

/**
 * Planning with fixed rules, for when there is no AI at hand. It knows
 * keywords, sentence limits and lengths, not meaning: a starting point to
 * edit, clearly weaker than the director.
 */

type Rule = { pattern: RegExp; motif: Beat["motif"]; object?: Beat["object"]; background?: Beat["background"]; tone?: Beat["tone"] };

// Portuguese, English, Spanish and French stems. First match wins.
const RULES: Rule[] = [
  { pattern: /^(cort|cut$|cuts$|expuls|reject|rejeit|rechaz|rompe|broke|separ)/, motif: "slice", tone: "tense" },
  { pattern: /^(falh|fracass|fail|errei|errar|erro|erros|miss|echec|échou)/, motif: "miss", background: "ink", tone: "frustrated" },
  { pattern: /^(suce|succe|vence|venci|vitóri|win$|won$|consegui|logr|éxito|réuss|gagn)/, motif: "score", background: "ink", tone: "triumphant" },
  { pattern: /^(perd|lost$|lose|loss|morr|died|death|morte|escur|dark|perdu)/, motif: "lights_out", background: "ink", tone: "sad" },
  { pattern: /^(milhares|milhões|centenas|thousand|million|hundred|miles$|millones|cientos|milliers|centaines|repet|muitos|muitas)/, motif: "multiply" },
  { pattern: /^(dinheiro|money|euro|dólar|dollar|dinero|argent|preço|price)/, motif: "multiply", object: "coin" },
  { pattern: /^(tempo|time$|hora|horas|hour|minut|anos$|years|años|esper|wait|temps|heure)/, motif: "clock", tone: "calm" },
  { pattern: /^(sozinh|solidão|alone|lonel|solo$|soledad|seul)/, motif: "alone", background: "ink", tone: "sad" },
  { pattern: /^(cresc|grow|grew|aprend|learn|evolu|crec|appren|grandi)/, motif: "grow", background: "paper", tone: "hopeful" },
  { pattern: /^(memóri|lembr|remember|memor|recuerd|souven|família|family|famille|infância|childhood)/, motif: "photos", background: "paper" },
  { pattern: /^(descob|discover|revel|segredo|secret|descub|découv|verdade|truth)/, motif: "reveal", tone: "curious" },
  { pattern: /^(nunca|never|mentira|myth|mito|jamais)/, motif: "cross_out", tone: "urgent" },
  { pattern: /^(sistema|system|process|funciona|works|método|method|système)/, motif: "diagram", object: "gear" },
  { pattern: /^(ideia|idea|idée|tecnolog|technolog|inteligência|intelligence)/, motif: "rise", object: "bulb" },
  { pattern: /^(aument|increase|subiu|sobe|crescimento|growth)/, motif: "chart_up" },
  { pattern: /^(caiu|queda|diminu|decrease|drop|crise|crisis)/, motif: "chart_down" },
  { pattern: /^(versus|contra|against|diferença|difference)/, motif: "versus" },
];

const clean = (word: string) => word.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
const isNumber = (word: string) => /\d/.test(word);
const OBJECT_HINTS: [RegExp, Beat["object"]][] = [
  [/basquet|basket|futebol|football|soccer|bola|ball|team|equipa/, "ball"],
  [/escola|school|livro|book|estud|professor|teacher|educa/, "book"],
  [/dinheiro|money|euro|dólar|invest|banco|bank/, "coin"],
  [/telemóvel|phone|redes sociais|social media|app /, "phone"],
  [/amor|love|coração|heart|família|family/, "heart"],
  [/ideia|idea|inteligência|intelligence|criativ/, "bulb"],
  [/pessoas|people|gente|equipa/, "person"],
];

export function basicPlan(transcript: Transcript, settings: Settings): ClipPlan {
  const { words } = transcript;
  const units = sentences(words);
  const [min, max] = TARGETS[settings.target];
  const seconds = (a: number, b: number) => words[b].end - words[a].start;
  const wholeText = textOf(words, 0, words.length - 1).toLowerCase();
  const object = OBJECT_HINTS.find(([p]) => p.test(wholeText))?.[1] ?? "star";
  const topicWords = new Set(settings.topic.split(/\s+/).map(clean).filter((w) => w.length > 3));

  // Every run of whole sentences that fits the length is a candidate.
  const candidates: PlannedClip[] = [];
  for (let i = 0; i < units.length; i++) {
    for (let j = i; j < units.length; j++) {
      const length = seconds(units[i].start, units[j].end);
      if (length > max) break;
      const everything = i === 0 && j === units.length - 1;
      if (length < min && !everything) continue;
      candidates.push(describe(units[i].start, units[j].end));
    }
  }
  // One sentence can be longer than the limit, or nothing may fit: take the best opening stretch.
  if (candidates.length === 0) {
    let j = 0;
    while (j < units.length - 1 && seconds(0, units[j + 1].end) <= max) j++;
    candidates.push(describe(0, units[j].end));
  }

  const rank = (c: PlannedClip) => c.scores.opening + c.scores.standalone + c.scores.educational + c.scores.visual;
  const picked: PlannedClip[] = [];
  for (const c of candidates.sort((a, b) => rank(b) - rank(a))) {
    if (picked.length === 5) break;
    if (picked.every((p) => c.start_word > p.end_word || c.end_word < p.start_word)) picked.push(c);
  }

  return { summary: "Planned with basic rules, without AI. Check every clip before using it.", clips: picked };

  function describe(start: number, end: number): PlannedClip {
    const range = words.slice(start, end + 1);
    const first = range.slice(0, 12).map((w) => w.text);
    const matches = range.filter((w) => ruleFor(w)).length;
    const onTopic = range.filter((w) => topicWords.has(clean(w.text))).length;
    const opening = 45 + (first.some((w) => w.includes("?")) ? 25 : 0) + (first.some(isNumber) ? 15 : 0) + (/^(e|mas|and|but|so|porque|because|pero|mais|et)$/.test(clean(first[0])) ? -30 : 10);
    const density = Math.min(1, (matches / range.length) * 12);
    return {
      title: range.slice(0, 7).map((w) => w.text).join(" ").replace(/[.,;:]$/, ""),
      topic: settings.topic || range.filter((w) => clean(w.text).length > 6).slice(0, 3).map((w) => clean(w.text)).join(", "),
      start_word: start,
      end_word: end,
      scores: {
        clarity: 60,
        standalone: opening < 40 ? 40 : 65,
        educational: Math.min(90, 45 + onTopic * 10 + matches * 3),
        retention: 50,
        opening: Math.max(10, Math.min(95, opening)),
        visual: Math.round(40 + density * 50),
      },
      reason: `Whole sentences that fit ${settings.target} s, with ${matches} words that suggest a picture.`,
      context_warning: null,
      caption: textOf(words, start, Math.min(end, start + 20)).slice(0, 190),
      hashtags: [],
      beats: planBeats(words, start, end, object),
    };
  }
}

const SPEAKER = ["circle", "full", "framed"] as const;
const ruleFor = (word: Word) => RULES.find((r) => r.pattern.test(clean(word.text)));

/** Cuts a clip in beats at punctuation, pauses or 9 words, and looks each one up in the rules. */
export function planBeats(words: Word[], start: number, end: number, object: Beat["object"]): Beat[] {
  const groups: [number, number][] = [];
  let from = start;
  for (let i = start; i <= end; i++) {
    const count = i - from + 1;
    const gap = i < end ? words[i + 1].start - words[i].end : 0;
    const remaining = end - i;
    const breaks = (/[.!?…,;:]["'”»]*$/.test(words[i].text) && count >= 3) || gap > 0.45 || count >= 9;
    if (i === end || (breaks && remaining >= 2)) {
      groups.push([from, i]);
      from = i + 1;
    }
  }

  let previous: Beat["motif"] = "none";
  return groups.map(([a, b], n) => {
    const range = words.slice(a, b + 1);
    const hits = range.map((w, k) => ({ rule: ruleFor(w), index: a + k })).filter((h) => h.rule);
    const isLast = n === groups.length - 1;
    const chosen = isLast ? undefined : hits.find((h) => h.rule!.motif !== previous) ?? hits[0];
    const rule = chosen?.rule;
    const longest = range.reduce((best, w, k) => (clean(w.text).length > clean(words[best].text).length ? a + k : best), a);
    const main = chosen?.index ?? range.findIndex((w) => isNumber(w.text));
    const hero = chosen ? chosen.index : main >= 0 ? a + main : longest;
    const motif = rule?.motif ?? "none";
    previous = motif;
    const plain: Beat["background"][] = ["paper", "ink", "ink"];
    return {
      start_word: a,
      end_word: b,
      role: n === 0 ? "hook" : isLast ? "conclusion" : "explanation",
      tone: rule?.tone ?? "neutral",
      concept: clean(words[hero].text),
      reason: rule ? `Keyword "${clean(words[hero].text)}".` : "No keyword found, so the speaker stays on screen.",
      background: rule?.background ?? plain[n % 3],
      footage: rule ? "hidden" : SPEAKER[n % 3],
      motif,
      object: rule?.object ?? object,
      // Full-frame footage keeps the face free.
      text_position: !rule && SPEAKER[n % 3] === "full" ? "bottom" : "top",
      emphasis: [{ word: hero, weight: "hero" }],
      ghost_word: false,
      camera: n % 2 ? "push_in" : "still",
      transition: n > 0 && n % 4 === 0 ? "slide" : "cut",
      hold_pause_after: false,
      asset_wish: null,
    };
  });
}
