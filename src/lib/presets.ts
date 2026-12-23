import type { GradientPreset, LyricFontId, LyricLine } from "@/types/symphonia";

export interface SolidColorPreset {
  id: string;
  name: string;
  hex: string;
}

export const SOLID_PRESETS: SolidColorPreset[] = [
  { id: "pure-white", name: "Pure White", hex: "#FFFFFF" },
  { id: "brat-green", name: "Acid Lime", hex: "#8ACE00" },
  { id: "pitch-black", name: "Obsidian", hex: "#0C0C0C" },
  { id: "warm-paper", name: "Warm Paper", hex: "#F2EFE8" },
  { id: "sage-mist", name: "Sage Mist", hex: "#D6E2D5" },
  { id: "sky-wash", name: "Sky Wash", hex: "#DCE7F2" },
  { id: "clay-blush", name: "Clay Blush", hex: "#F1D9D0" },
  { id: "deep-forest", name: "Deep Pine", hex: "#122B22" },
  { id: "cobalt-ink", name: "Cobalt Ink", hex: "#142B66" },
  { id: "crimson-velvet", name: "Crimson", hex: "#7A1624" },
];

export const GRADIENT_PRESETS: GradientPreset[] = [
  { id: "morning-fog", name: "Morning Fog", from: "#F7F7F5", to: "#D9DED8", angle: 145 },
  { id: "citrus-glow", name: "Citrus Glow", from: "#95D600", to: "#C8EA66", angle: 135 },
  { id: "midnight-slate", name: "Midnight Slate", from: "#101419", to: "#26323F", angle: 160 },
  { id: "sunlit-sand", name: "Sunlit Sand", from: "#F4E5D2", to: "#E4C0A1", angle: 140 },
  { id: "ocean-depth", name: "Ocean Depth", from: "#0E2A38", to: "#1C5668", angle: 150 },
  { id: "rose-dawn", name: "Rose Dawn", from: "#F5D7D4", to: "#DF9C99", angle: 135 },
];

export interface FontOption {
  id: LyricFontId;
  label: string;
  caption: string;
  canvasFamily: string;
  weight: string;
  defaultCondensed: boolean;
}

export const LYRIC_FONTS: FontOption[] = [
  {
    id: "brat_arial",
    label: "Arial Classic",
    caption: "Gaya contoh video",
    canvasFamily: 'Arial, "Helvetica Neue", Helvetica, sans-serif',
    weight: "400",
    defaultCondensed: true,
  },
  {
    id: "inter_tight",
    label: "Swiss Sans",
    caption: "Tegas & bersih",
    canvasFamily: 'var(--font-inter), Inter, "Helvetica Neue", sans-serif',
    weight: "500",
    defaultCondensed: false,
  },
  {
    id: "space_grotesk",
    label: "Grotesk Neo",
    caption: "Geometris modern",
    canvasFamily: 'var(--font-space-grotesk), "Space Grotesk", sans-serif',
    weight: "500",
    defaultCondensed: false,
  },
  {
    id: "instrument_serif",
    label: "Editorial Serif",
    caption: "Puitis & kontras",
    canvasFamily: 'var(--font-instrument-serif), Georgia, serif',
    weight: "400",
    defaultCondensed: false,
  },
];

export const DEFAULT_DEMO_LYRICS: LyricLine[] = [
  { id: "demo-0", startSec: 0.4, endSec: 4.4, text: "How did this fit in your story?" },
  { id: "demo-1", startSec: 4.5, endSec: 6.5, text: "Yeah" },
  { id: "demo-2", startSec: 6.7, endSec: 11.2, text: "Why'd you let them judge your body?" },
  { id: "demo-3", startSec: 11.4, endSec: 13.4, text: "Yeah" },
  { id: "demo-4", startSec: 13.6, endSec: 18.6, text: "I'll be waitin' there outside, yeah" },
  { id: "demo-5", startSec: 18.8, endSec: 24.4, text: "Please don't be long, 'cause I want your arms" },
  { id: "demo-6", startSec: 24.6, endSec: 29.8, text: "Life is too short, but I will live for you" },
];
