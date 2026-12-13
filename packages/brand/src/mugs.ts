import classicCream from "./assets/mug-classic-cream.png";
import espressoSaucer from "./assets/mug-espresso-saucer.png";
import travelTumbler from "./assets/mug-travel-tumbler.png";
import latteDiner from "./assets/mug-latte-diner.png";
import darkRoast from "./assets/mug-dark-roast.png";
import terracotta from "./assets/mug-terracotta.png";

export type MugVariant =
  | "classic-cream"
  | "espresso-saucer"
  | "travel-tumbler"
  | "latte-diner"
  | "dark-roast"
  | "terracotta";

/**
 * What the helper is doing — each one has its own eye expression.
 *  idle      resting face for the mug (its signature eyes) + blinking
 *  listening the user is typing: eyes look down toward the message box
 *  thinking  waiting on the AI: eyes glance up to the side, glow pulses
 *  reading   reading a file / email / page: half-lidded eyes scanning left→right
 *  working   moving files, clicking, typing: focused eyes darting side to side
 *  waiting   needs the user (approval, 2FA): wide eyes, gentle bounce
 *  happy     task finished: ^ ^ with a little hop
 *  error     something went wrong: worried, drooping eyes
 *  sleepy    not set up yet / offline: sleepy slits, slow breathing glow
 */
export type MugState =
  | "idle"
  | "listening"
  | "thinking"
  | "reading"
  | "working"
  | "waiting"
  | "happy"
  | "error"
  | "sleepy";

export type EyeShape = "happy" | "pill" | "pillWide" | "round" | "slit";

export interface MugInfo {
  id: MugVariant;
  name: string;
  tagline: string;
  /** artwork: 300×300 transparent PNG, mug bottom-aligned, visor left blank */
  src: string;
  /** tight bounding box of the mug in artwork pixels [x, y, w, h] (for logos / centring) */
  bounds: [number, number, number, number];
  /** visor box in artwork pixels [x, y, w, h] */
  visor: [number, number, number, number];
  /** eye centres in artwork pixels (left, right) */
  eyes: [[number, number], [number, number]];
  /** resting expression from the original illustration */
  rest: [EyeShape, EyeShape];
}

export const MUG_VARIANTS: MugInfo[] = [
  {
    id: "classic-cream",
    name: "Classic Cream",
    tagline: "Cheerful all-rounder",
    src: classicCream,
    bounds: [24, 67, 252, 225],
    visor: [48, 132, 144, 91],
    eyes: [[86.2, 172.9], [150.5, 173]],
    rest: ["happy", "happy"],
  },
  {
    id: "espresso-saucer",
    name: "Espresso & Saucer",
    tagline: "Small cup, sharp focus",
    src: espressoSaucer,
    bounds: [16, 91, 267, 201],
    visor: [71, 147, 128, 74],
    eyes: [[106.7, 182.2], [161, 182.2]],
    rest: ["pill", "pill"],
  },
  {
    id: "travel-tumbler",
    name: "Travel Tumbler",
    tagline: "Always on the go",
    src: travelTumbler,
    bounds: [57, 31, 185, 261],
    visor: [89, 102, 120, 73],
    eyes: [[122.4, 138], [174.8, 138]],
    rest: ["round", "happy"],
  },
  {
    id: "latte-diner",
    name: "Latte Diner",
    tagline: "Sturdy and alert",
    src: latteDiner,
    bounds: [18, 69, 264, 223],
    visor: [45, 134, 143, 81],
    eyes: [[87.4, 172.5], [145.6, 172.6]],
    rest: ["pillWide", "pillWide"],
  },
  {
    id: "dark-roast",
    name: "Dark Roast",
    tagline: "Calm under pressure",
    src: darkRoast,
    bounds: [24, 68, 251, 224],
    visor: [51, 133, 138, 79],
    eyes: [[87.9, 169.8], [151.5, 169.9]],
    rest: ["slit", "slit"],
  },
  {
    id: "terracotta",
    name: "Terracotta Signature",
    tagline: "The house special",
    src: terracotta,
    bounds: [26, 67, 248, 225],
    visor: [52, 132, 138, 84],
    eyes: [[90.6, 169.3], [150.4, 169.1]],
    rest: ["happy", "happy"],
  },
];

export const mugInfo = (id: MugVariant): MugInfo => MUG_VARIANTS.find((m) => m.id === id) ?? MUG_VARIANTS[0];

export const MUG_STATES: { id: MugState; label: string }[] = [
  { id: "idle", label: "Idle" },
  { id: "listening", label: "Listening" },
  { id: "thinking", label: "Thinking" },
  { id: "reading", label: "Reading" },
  { id: "working", label: "Working" },
  { id: "waiting", label: "Needs you" },
  { id: "happy", label: "Done!" },
  { id: "error", label: "Oops" },
  { id: "sleepy", label: "Sleepy" },
];
