import * as THREE from "three";
import { monotone, smoothstep } from "./timeline";

/**
 * Colour grading / lighting "looks" for the film. The scene crossfades
 * between them by progress, so sky, fog, light and ground blend continuously.
 * Shader colours are display-space (custom shaders skip tone mapping, like
 * Atmosphere.tsx); light colours go through three's colour management.
 */

const COLORS = [
  "zenith",
  "horizon",
  "horizonSun",
  "planet",
  "fog",
  "sun",
  "key",
  "hemiSky",
  "hemiGround",
  "under",
  "cloudLit",
  "cloudShade",
  "cloudValley",
] as const;
const SCALARS = [
  "white",
  "fogDensity",
  "stars",
  "limb",
  "dip",
  "curve",
  "sunEl",
  "sunGlow",
  "keyInt",
  "hemiInt",
  "underInt",
  "env",
  "exposure",
  "cloudAlpha",
  "puffAlpha",
  "ground",
  "airport",
  "city",
  "landing",
] as const;

type ColorKey = (typeof COLORS)[number];
type ScalarKey = (typeof SCALARS)[number];
type Preset = Record<ColorKey, string> & Record<ScalarKey, number>;

const DUSK: Preset = {
  zenith: "#10153a",
  horizon: "#5a476c",
  horizonSun: "#e2825a",
  planet: "#17141f",
  fog: "#6a5672",
  sun: "#ff9a62",
  key: "#ff9b6b",
  hemiSky: "#6f6aa0",
  hemiGround: "#2c2030",
  under: "#ffb070",
  cloudLit: "#e9a594",
  cloudShade: "#4c3f66",
  cloudValley: "#1a1630",
  white: 0,
  fogDensity: 0.0021,
  stars: 0.22,
  limb: 0,
  dip: 0,
  curve: 0,
  sunEl: -2.5,
  sunGlow: 0.95,
  keyInt: 1.7,
  hemiInt: 0.55,
  underInt: 0.18,
  env: 0.75,
  exposure: 1,
  cloudAlpha: 0,
  puffAlpha: 0,
  ground: 1,
  airport: 1,
  city: 0,
  landing: 1,
};

const CLIMB: Preset = {
  ...DUSK,
  horizon: "#76607e",
  fog: "#8a7488",
  fogDensity: 0.0065,
  stars: 0.08,
  keyInt: 1.9,
  hemiInt: 0.7,
  env: 0.9,
  landing: 0.5,
  puffAlpha: 1,
};

const WHITE: Preset = {
  ...CLIMB,
  zenith: "#cdbfc6",
  horizon: "#cdbcc4",
  horizonSun: "#e8cbbd",
  fog: "#d2c3c8",
  white: 1,
  fogDensity: 0.04,
  stars: 0,
  keyInt: 0.7,
  key: "#ffe0cc",
  hemiSky: "#efe2e6",
  hemiGround: "#b9a6b4",
  hemiInt: 1.25,
  underInt: 0,
  env: 1.25,
  exposure: 1.05,
  cloudLit: "#f3dfda",
  cloudShade: "#a493a8",
  cloudAlpha: 1,
  puffAlpha: 1,
  ground: 0,
  airport: 0,
  landing: 0,
};

const GOLDEN: Preset = {
  zenith: "#232657",
  horizon: "#b8788a",
  horizonSun: "#ffa765",
  planet: "#3a2c4c",
  fog: "#d8a090",
  sun: "#ffb070",
  key: "#ffb27c",
  hemiSky: "#a59bd2",
  hemiGround: "#c4838a",
  under: "#eca592",
  cloudLit: "#ffb596",
  cloudShade: "#5b4a7a",
  cloudValley: "#1b1733",
  white: 0,
  fogDensity: 0.0006,
  stars: 0,
  limb: 0,
  dip: 0,
  curve: 0,
  sunEl: 4.5,
  sunGlow: 1.35,
  keyInt: 3.1,
  hemiInt: 0.55,
  underInt: 0.45,
  env: 1.05,
  exposure: 1.02,
  cloudAlpha: 1,
  puffAlpha: 0.85,
  ground: 0,
  airport: 0,
  city: 0,
  landing: 0,
};

const EDGE: Preset = {
  zenith: "#010208",
  horizon: "#0d1636",
  horizonSun: "#2d2440",
  planet: "#03050c",
  fog: "#0b1022",
  sun: "#ff8a5a",
  key: "#9cb2ff",
  hemiSky: "#1c2546",
  hemiGround: "#05070d",
  under: "#3060ff",
  cloudLit: "#2a3050",
  cloudShade: "#0c1024",
  cloudValley: "#04060c",
  white: 0,
  fogDensity: 0,
  stars: 1,
  limb: 1,
  dip: 0.15,
  curve: 1.1,
  sunEl: -7,
  sunGlow: 0.25,
  keyInt: 0.55,
  hemiInt: 0.3,
  underInt: 0.08,
  env: 0.28,
  exposure: 1.12,
  cloudAlpha: 0,
  puffAlpha: 0,
  ground: 0,
  airport: 0,
  city: 0,
  landing: 0,
};

const NIGHT: Preset = {
  zenith: "#04071a",
  horizon: "#1d2046",
  horizonSun: "#2a2240",
  planet: "#0b0c18",
  fog: "#151a34",
  sun: "#ff8a5a",
  key: "#8fa2d8",
  hemiSky: "#27305c",
  hemiGround: "#3a2418",
  under: "#ff9a52",
  cloudLit: "#2a3050",
  cloudShade: "#0c1024",
  cloudValley: "#04060c",
  white: 0,
  fogDensity: 0.00085,
  stars: 0.55,
  limb: 0,
  dip: 0,
  curve: 0,
  sunEl: -12,
  sunGlow: 0.1,
  keyInt: 0.45,
  hemiInt: 0.38,
  underInt: 0.75,
  env: 0.3,
  exposure: 1.08,
  cloudAlpha: 0,
  puffAlpha: 0,
  ground: 1,
  airport: 0,
  city: 1,
  landing: 1,
};

const SCHEDULE: [number, Preset][] = [
  [0, DUSK],
  [0.2, DUSK],
  [0.31, CLIMB],
  [0.355, WHITE],
  [0.39, WHITE],
  [0.43, GOLDEN],
  [0.62, GOLDEN],
  [0.74, EDGE],
  [0.8, EDGE],
  [0.88, NIGHT],
  [1, NIGHT],
];

/** Sun azimuth (deg, 0 = +X, 90 = +Z). Swings round inside the white-out. */
const SUN_AZ = monotone([
  [0, 238],
  [0.355, 238],
  [0.392, 410],
  [1, 410],
]);
/** Landing lights: on until climb, back on for approach. */
const LANDING = monotone([
  [0, 1],
  [0.3, 1],
  [0.36, 0],
  [0.88, 0],
  [0.92, 1],
  [1, 1],
]);

/** Display-space colour (no sRGB → linear conversion). */
const raw = (hex: string, out: THREE.Color) => out.setStyle(hex, THREE.LinearSRGBColorSpace);

type ColorPair = { display: THREE.Color; linear: THREE.Color };

export type Look = Record<ColorKey, ColorPair> &
  Record<ScalarKey, number> & { sunAz: number; sunDir: THREE.Vector3 };

export function createLook(): Look {
  const out = { sunAz: 0, sunDir: new THREE.Vector3() } as Look;
  for (const k of COLORS) out[k] = { display: new THREE.Color(), linear: new THREE.Color() };
  for (const k of SCALARS) out[k] = 0;
  return out;
}

const ca = new THREE.Color();
const cb = new THREE.Color();

export function sampleLook(p: number, out: Look) {
  let i = 0;
  while (i < SCHEDULE.length - 2 && p > SCHEDULE[i + 1][0]) i++;
  const [pa, A] = SCHEDULE[i];
  const [pb, B] = SCHEDULE[i + 1];
  const t = pb > pa ? smoothstep(pa, pb, p) : 0;
  for (const k of COLORS) {
    raw(A[k], ca);
    raw(B[k], cb);
    out[k].display.copy(ca).lerp(cb, t);
    out[k].linear.setStyle(A[k]).lerp(cb.setStyle(B[k]), t);
  }
  for (const k of SCALARS) out[k] = A[k] + (B[k] - A[k]) * t;
  out.landing = LANDING(p);
  out.sunAz = SUN_AZ(p);
  const az = THREE.MathUtils.degToRad(out.sunAz);
  const el = THREE.MathUtils.degToRad(out.sunEl);
  out.sunDir.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
  return out;
}
