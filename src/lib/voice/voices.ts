import type { Character } from "@/lib/story/schema";

/**
 * Kokoro v1.0 English voices (Apache 2.0, free for commercial use).
 * Grades from the model card; we only cast voices rated C+ or better,
 * best first, so the main characters get the best voices.
 */
export interface KokoroVoice {
  id: string;
  label: string;
  gender: "female" | "male";
  accent: "american" | "british";
  grade: number; // 0 (F) to 10 (A)
}

export const KOKORO_VOICES: KokoroVoice[] = [
  { id: "af_heart", label: "Heart (US, warm)", gender: "female", accent: "american", grade: 10 },
  { id: "af_bella", label: "Bella (US, bright)", gender: "female", accent: "american", grade: 9 },
  { id: "af_nicole", label: "Nicole (US, soft)", gender: "female", accent: "american", grade: 7 },
  { id: "bf_emma", label: "Emma (UK)", gender: "female", accent: "british", grade: 7 },
  { id: "af_aoede", label: "Aoede (US)", gender: "female", accent: "american", grade: 6 },
  { id: "af_kore", label: "Kore (US)", gender: "female", accent: "american", grade: 6 },
  { id: "af_sarah", label: "Sarah (US)", gender: "female", accent: "american", grade: 6 },
  { id: "af_sky", label: "Sky (US, light)", gender: "female", accent: "american", grade: 5 },
  { id: "am_michael", label: "Michael (US)", gender: "male", accent: "american", grade: 6 },
  { id: "am_fenrir", label: "Fenrir (US, deep)", gender: "male", accent: "american", grade: 6 },
  { id: "am_puck", label: "Puck (US, lively)", gender: "male", accent: "american", grade: 6 },
  { id: "bm_george", label: "George (UK)", gender: "male", accent: "british", grade: 5 },
  { id: "bm_fable", label: "Fable (UK)", gender: "male", accent: "british", grade: 5 },
];

export const NARRATOR_DEFAULT = "bm_george";

export interface VoiceSetting {
  voice: string;
  /** Kokoro speed: 1 is normal. Children and teens speak a little faster. */
  speed: number;
}

const SPEED: Record<Character["age_group"], number> = { child: 1.1, teen: 1.05, adult: 1, elder: 0.92 };

/**
 * Gives every character a distinct voice that fits gender, accent and age,
 * keeping any voice the creator already chose. Children get the lightest
 * voice available because Kokoro has no child voices.
 */
export function assignVoices(
  characters: Character[],
  existing: Record<string, VoiceSetting> = {},
): Record<string, VoiceSetting> {
  const result: Record<string, VoiceSetting> = {};
  const used = new Set<string>();
  for (const c of characters) {
    const kept = existing[c.id];
    if (kept && KOKORO_VOICES.some((v) => v.id === kept.voice)) {
      result[c.id] = kept;
      used.add(kept.voice);
    }
  }

  for (const c of characters) {
    if (result[c.id]) continue;
    const gender = c.gender === "male" ? "male" : "female";
    const british = /\b(british|english accent|uk|london|scottish|irish)\b/i.test(c.voice);
    const candidates = KOKORO_VOICES.filter((v) => v.gender === gender)
      .map((v) => {
        let score = v.grade;
        if (british === (v.accent === "british")) score += 3;
        if (c.age_group === "child" && v.id === "af_sky") score += 8;
        if (/\b(deep|low|gravelly)\b/i.test(c.voice) && v.id === "am_fenrir") score += 4;
        if (/\b(soft|gentle|tired|whisper)\b/i.test(c.voice) && v.id === "af_nicole") score += 3;
        if (used.has(v.id)) score -= 20;
        return { v, score };
      })
      .sort((a, b) => b.score - a.score);
    const pick = candidates[0].v;
    used.add(pick.id);
    result[c.id] = { voice: pick.id, speed: SPEED[c.age_group] };
  }

  result.narrator = existing.narrator ?? { voice: NARRATOR_DEFAULT, speed: 0.95 };
  return result;
}
