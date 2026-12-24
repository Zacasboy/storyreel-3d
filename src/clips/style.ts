import type { Beat, Settings } from "@/lib/clips/schema";

/** One light page, one black, one colour. The same three carry the whole clip. */
export interface Palette {
  name: string;
  paper: string;
  ink: string;
  accent: string;
}

export const STYLES: Record<Settings["style"], Palette> = {
  editorial_red: { name: "Editorial red", paper: "#efece4", ink: "#0d0c0d", accent: "#d3103f" },
  sunset: { name: "Sunset", paper: "#fbf1e6", ink: "#1c1f3b", accent: "#e2762a" },
  electric_blue: { name: "Electric blue", paper: "#eef1f6", ink: "#0a0e1a", accent: "#2457ff" },
  mono: { name: "Black and white", paper: "#f2f2f0", ink: "#0c0c0c", accent: "#6e6e6e" },
};

export const FONT = '"Inter Variable", "Helvetica Neue", Helvetica, Arial, sans-serif';

export interface Tones {
  page: string;
  text: string;
  accent: string;
  /** Lines and shapes drawn on the page. */
  line: string;
}

export function tonesFor(palette: Palette, background: Beat["background"]): Tones {
  if (background === "paper") return { page: palette.paper, text: palette.ink, accent: palette.accent, line: palette.ink };
  if (background === "accent") return { page: palette.accent, text: "#ffffff", accent: palette.ink, line: "#ffffff" };
  return { page: palette.ink, text: "#ffffff", accent: palette.accent, line: "#ffffff" };
}
