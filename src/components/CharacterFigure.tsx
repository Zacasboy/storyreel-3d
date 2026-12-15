import type { Character } from "@/lib/story/schema";
import styles from "./studio.module.css";

/**
 * A flat stand-in for the 3D character: head, hair, top and legs in the
 * character's own colours. Lets the creator check the cast's look before
 * the renderer exists.
 */
export function CharacterFigure({ character, size = 72 }: { character: Character; size?: number }) {
  const child = character.age_group === "child";
  const scale = child ? 0.78 : 1;
  const hair = character.hair_style;
  const longHair = hair === "long_straight" || hair === "long_wavy" || hair === "ponytail";
  return (
    <svg
      className={styles.figure}
      width={size}
      height={size * 1.4}
      viewBox="0 0 100 140"
      role="img"
      aria-label={`${character.name}: ${character.hair_style.replace("_", " ")} hair, ${character.top_style}`}
    >
      <g transform={`translate(${50 - 50 * scale} ${140 - 140 * scale}) scale(${scale})`}>
        {longHair && <rect x="26" y="22" width="48" height="52" rx="18" fill={character.hair_color} />}
        <rect x="30" y="74" width="40" height="44" rx="10" fill={character.top_color} />
        <rect x="34" y="114" width="13" height="24" rx="5" fill={character.bottom_color} />
        <rect x="53" y="114" width="13" height="24" rx="5" fill={character.bottom_color} />
        <rect x="44" y="64" width="12" height="12" fill={character.skin_tone} />
        <circle cx="50" cy="42" r="24" fill={character.skin_tone} />
        {hair !== "bald" && hair !== "buzz" && (
          <path d="M26 42 a24 24 0 0 1 48 0 q-24 -10 -48 0z" fill={character.hair_color} />
        )}
        {hair === "buzz" && <path d="M28 36 a22 20 0 0 1 44 0z" fill={character.hair_color} opacity="0.75" />}
        {hair === "pigtail_buns" && (
          <>
            <circle cx="28" cy="22" r="9" fill={character.hair_color} />
            <circle cx="72" cy="22" r="9" fill={character.hair_color} />
          </>
        )}
        {hair === "curly" && <circle cx="50" cy="18" r="16" fill={character.hair_color} />}
        <ellipse cx="41" cy="46" rx="3.2" ry="3.8" fill="#1c1f3b" />
        <ellipse cx="59" cy="46" rx="3.2" ry="3.8" fill="#1c1f3b" />
        <path d="M45 56 q5 3 10 0" stroke="#1c1f3b" strokeWidth="2" fill="none" strokeLinecap="round" />
      </g>
    </svg>
  );
}
