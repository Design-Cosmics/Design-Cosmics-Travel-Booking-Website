/**
 * THE JOURNEY — pure timeline maths shared by the DOM overlay and the WebGL
 * scene. No three.js import here, so the overlay can use it without pulling
 * the 3D bundle into the page chunk.
 *
 * Scroll progress p ∈ [0, 1] maps to one continuous flight. World units are
 * Airliner units (1 u ≈ 4.8 m); the aircraft flies along +X the whole way.
 */

export type ChapterId = "departure" | "wheels" | "weather" | "golden" | "edge" | "approach";

export const CHAPTERS: { id: ChapterId; name: string; start: number; end: number }[] = [
  { id: "departure", name: "Departure", start: 0, end: 0.14 },
  { id: "wheels", name: "Wheels up", start: 0.14, end: 0.3 },
  { id: "weather", name: "Through the weather", start: 0.3, end: 0.44 },
  { id: "golden", name: "The golden hour", start: 0.44, end: 0.64 },
  { id: "edge", name: "Where the blue runs out", start: 0.64, end: 0.8 },
  { id: "approach", name: "Approach", start: 0.8, end: 1 },
];

/** Shared mutable state: the overlay writes `progress`, the scene damps `smooth`. */
export const film = { progress: 0, smooth: 0 };

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export type Key = readonly [number, number];

/** Piecewise linear. */
export function linear(keys: readonly Key[], p: number) {
  if (p <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [b, vb] = keys[i];
    if (p <= b) {
      const [a, va] = keys[i - 1];
      return va + (vb - va) * ((p - a) / (b - a));
    }
  }
  return keys[keys.length - 1][1];
}

/**
 * Monotone cubic (Fritsch–Carlson) interpolation: smooth velocity through the
 * keys without overshoot, so camera moves and altitude never "bounce".
 */
export function monotone(keys: readonly Key[]) {
  const n = keys.length;
  const xs = keys.map((k) => k[0]);
  const ys = keys.map((k) => k[1]);
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  const m: number[] = new Array(n).fill(0);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  return (p: number) => {
    if (p <= xs[0]) return ys[0];
    if (p >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (p > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    const t = (p - xs[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * ys[i] +
      (t3 - 2 * t2 + t) * h * m[i] +
      (-2 * t3 + 3 * t2) * ys[i + 1] +
      (t3 - t2) * h * m[i + 1]
    );
  };
}

/* ------------------------------------------------------------------ */
/* Flight path                                                         */
/* ------------------------------------------------------------------ */

/** Height of the airliner's origin above the tarmac with gear down. */
export const GEAR_H = 1.95;
/** Top of the cumulus deck. */
export const CLOUD_TOP = 96;
/** Lift-off point. */
export const LIFT = 0.236;

/** Along-track speed, world units per unit of progress. */
const SPEED: Key[] = [
  [0, 0],
  [0.14, 0],
  [0.3, 6500],
  [0.46, 7000],
  [0.8, 7000],
  [1, 4200],
];

const N = 4096;
const X_TABLE = (() => {
  const t = new Float64Array(N + 1);
  let x = 0;
  for (let i = 1; i <= N; i++) {
    const a = (i - 1) / N;
    const b = i / N;
    x += ((linear(SPEED, a) + linear(SPEED, b)) / 2) * (b - a);
    t[i] = x;
  }
  return t;
})();

/** Along-track position. */
export function xOf(p: number) {
  const f = clamp(p, 0, 1) * N;
  const i = Math.min(N - 1, Math.floor(f));
  return X_TABLE[i] + (X_TABLE[i + 1] - X_TABLE[i]) * (f - i);
}
export const speedOf = (p: number) => linear(SPEED, clamp(p, 0, 1));

export const X_END = xOf(1);
/** Destination runway threshold: short final, ~5° glideslope. */
export const DEST_X = X_END + 205;

/** Altitude above the tarmac (world units). Artistic, not to scale. */
export const altOf = monotone([
  [0, 0],
  [LIFT, 0],
  [0.3, 28],
  [0.34, 52],
  [0.385, CLOUD_TOP],
  [0.42, 108],
  [0.46, 110],
  [0.64, 112],
  [0.8, 125],
  [0.87, 82],
  [0.94, 40],
  [1, 18],
]);

/* ------------------------------------------------------------------ */
/* Story telemetry for the HUD                                         */
/* ------------------------------------------------------------------ */

const ALT_FT = monotone([
  [0, 0],
  [LIFT, 0],
  [0.3, 1800],
  [0.385, 14000],
  [0.46, 37000],
  [0.64, 39000],
  [0.8, 45000],
  [0.87, 24000],
  [0.94, 6000],
  [1, 900],
]);
const GS_KT: Key[] = [
  [0, 0],
  [0.14, 0],
  [LIFT, 165],
  [0.3, 250],
  [0.46, 488],
  [0.64, 505],
  [0.8, 512],
  [0.9, 280],
  [1, 148],
];

export const hudAlt = (p: number) => Math.max(0, Math.round(ALT_FT(p) / 10) * 10);
export const hudSpeed = (p: number) => Math.round(linear(GS_KT, p));
/** Fraction of the route flown (the story ends on short final). */
export const routeFraction = (p: number) => clamp(xOf(p) / X_END, 0, 1);
/** Distance to go in km: the whole route, down to a few km on short final. */
export const hudRemaining = (p: number, km: number) => {
  const f = routeFraction(p);
  return Math.round(km * (1 - f) + 3 * f);
};

/* ------------------------------------------------------------------ */
/* Camera choreography                                                 */
/* ------------------------------------------------------------------ */

/**
 * Spherical offset from the aircraft: azimuth (deg, 0 = ahead of the nose,
 * 90 = starboard), elevation (deg), distance, vertical fov, where the plane
 * sits on screen (NDC) and a little dutch roll.
 */
const CP = [0, 0.07, 0.14, 0.19, LIFT, 0.3, 0.36, 0.44, 0.5, 0.56, 0.64, 0.72, 0.8, 0.86, 0.93, 1];
const cam = (vals: number[]) => monotone(CP.map((p, i) => [p, vals[i]] as const));

export const CAM = {
  az: cam([28, 48, 70, 100, 130, 155, 192, 228, 205, 150, 100, 92, 86, 150, 166, 172]),
  el: cam([-4, -4.5, -4, -2.5, 0, 5, 8, 6, 12, 10, 6, 3, 2, 14, 11, 9]),
  dist: cam([15, 15.5, 16, 17, 18, 20, 22, 24, 21, 19, 20, 52, 68, 36, 29, 27]),
  fov: cam([36, 36, 38, 44, 46, 44, 42, 36, 34, 34, 35, 38, 40, 40, 40, 40]),
  ndcX: cam([0.3, 0.3, 0.26, 0.24, 0.2, 0.14, 0, -0.26, -0.28, -0.28, -0.2, 0.16, 0.18, -0.12, -0.18, -0.2]),
  ndcY: cam([0.02, 0.02, 0.0, 0.0, 0.02, 0.0, -0.14, -0.04, -0.04, -0.02, 0.0, 0.1, 0.12, -0.16, -0.22, -0.24]),
  roll: cam([0, 0, -1, -2, -2, -1, 0, 2, 3, 2, 0, -3, -4, 1, 2, 2]),
};
