import { mulberry } from "./shaders";
import { DEST_X } from "./timeline";

/**
 * Procedural lighting data for the two airports and the destination city.
 * Every light is a point sprite: position, colour (display space, may exceed
 * 1 for hot cores), world size, kind and phase.
 *
 * kind 0 steady · 1 sequenced flasher ("rabbit") · 2 slow beacon
 *      3 faint twinkle · 4 halo only (terminal / city glow)
 */

export type LightData = {
  pos: Float32Array;
  col: Float32Array;
  size: Float32Array;
  kind: Float32Array;
  phase: Float32Array;
  count: number;
};

class Builder {
  pos: number[] = [];
  col: number[] = [];
  size: number[] = [];
  kind: number[] = [];
  phase: number[] = [];
  add(x: number, y: number, z: number, c: readonly number[], s: number, k = 0, ph = 0) {
    this.pos.push(x, y, z);
    this.col.push(c[0], c[1], c[2]);
    this.size.push(s);
    this.kind.push(k);
    this.phase.push(ph);
  }
  done(): LightData {
    return {
      pos: new Float32Array(this.pos),
      col: new Float32Array(this.col),
      size: new Float32Array(this.size),
      kind: new Float32Array(this.kind),
      phase: new Float32Array(this.phase),
      count: this.size.length,
    };
  }
}

const hex = (h: number, k = 1) => [((h >> 16) & 255) / 255 * k, ((h >> 8) & 255) / 255 * k, (h & 255) / 255 * k] as const;

const C = {
  edge: hex(0xfff0d2, 1.5),
  caution: hex(0xffc860, 1.5),
  centre: hex(0xe6efff, 1.2),
  red: hex(0xff3428, 1.7),
  green: hex(0x3dff8a, 1.6),
  blue: hex(0x3d6bff, 1.7),
  taxiGreen: hex(0x40ff9a, 0.9),
  approach: hex(0xfff4e0, 1.5),
  strobe: hex(0xe8f0ff, 3.2),
  flood: hex(0xffcf8a, 1.4),
  sodium: hex(0xffa95c, 1.25),
  warmWhite: hex(0xffe3bd, 1.25),
  coolWhite: hex(0xcfe0ff, 1.15),
  teal: hex(0x7de8ff, 1.1),
  glow: hex(0xff9c55, 0.22),
};

export const RUNWAY = { length: 720, half: 5 };
/** Runway start (threshold) for departure and destination. */
export const DEP_X0 = -20;
export const DEST_X0 = DEST_X;

/** Runway, PAPI, approach lights and a parallel taxiway, starting at x0. */
function runway(b: Builder, x0: number, lite: boolean) {
  const L = RUNWAY.length;
  // Edge lights (last 600 m amber).
  for (let x = 0; x <= L; x += 12) {
    const c = x > L - 125 ? C.caution : C.edge;
    b.add(x0 + x, 0.25, 5.6, c, 1.0);
    b.add(x0 + x, 0.25, -5.6, c, 1.0);
  }
  // Centreline: white, then alternating red, then red.
  for (let x = 10; x <= L - 10; x += lite ? 10 : 5) {
    const fromEnd = L - x;
    const c = fromEnd < 60 ? C.red : fromEnd < 180 && Math.round(x / 5) % 2 ? C.red : C.centre;
    b.add(x0 + x, 0.06, 0, c, 0.65);
  }
  // Green threshold bar with wing bars; red end bar.
  for (let z = -6; z <= 6; z += 1) b.add(x0 - 0.5, 0.25, z, C.green, 1.2);
  for (let z = 7; z <= 11; z += 1) {
    b.add(x0 - 0.5, 0.25, z, C.green, 1.2);
    b.add(x0 - 0.5, 0.25, -z, C.green, 1.2);
  }
  for (let z = -5; z <= 5; z += 1) b.add(x0 + L + 0.5, 0.25, z, C.red, 1.1);
  // PAPI: two red, two white — on the glidepath.
  [9, 10.6, 12.2, 13.8].forEach((z, i) => b.add(x0 + 62, 0.7, -z, i < 2 ? C.red : C.edge, 1.7));
  // Approach lights: barrettes, a crossbar and the sequenced flashers.
  const stations = 18;
  for (let i = 1; i <= stations; i++) {
    const x = x0 - i * 10;
    const y = 0.6 + i * 0.05;
    for (let z = -1.6; z <= 1.61; z += 0.8) b.add(x, y, z, C.approach, 0.9);
    b.add(x, y + 0.3, 0, C.strobe, 3.2, 1, (stations - i) / stations / 2);
  }
  for (let z = 3; z <= 15; z += 1.5) {
    b.add(x0 - 100, 1.1, z, C.approach, 0.9);
    b.add(x0 - 100, 1.1, -z, C.approach, 0.9);
  }
  // Parallel taxiway with blue edges and green centreline, plus connectors.
  const tz = -34;
  for (let x = -40; x <= L + 20; x += lite ? 16 : 10) {
    b.add(x0 + x, 0.2, tz + 3.6, C.blue, 0.8);
    b.add(x0 + x, 0.2, tz - 3.6, C.blue, 0.8);
    if (!lite) b.add(x0 + x + 5, 0.05, tz, C.taxiGreen, 0.45);
  }
  for (const cx of [-10, 170, 420, L - 10]) {
    for (let z = tz + 4; z <= -7; z += 6) {
      b.add(x0 + cx - 3.6, 0.2, z, C.blue, 0.8);
      b.add(x0 + cx + 3.6, 0.2, z, C.blue, 0.8);
    }
  }
}

export function departureLights(lite: boolean): LightData {
  const b = new Builder();
  runway(b, DEP_X0, lite);
  // Apron flood masts and a few tiny stand lights.
  for (let x = -270; x <= 30; x += 38) {
    b.add(x, 9, -66, C.flood, 3.6);
    b.add(x + 1.2, 9, -66, C.flood, 3.6);
    b.add(x + 14, 0.4, -90, C.warmWhite, 0.7);
    b.add(x + 22, 0.4, -88, C.coolWhite, 0.6);
  }
  // Terminal glow, tower cab and beacon.
  for (let x = -250; x <= 10; x += 65) b.add(x, 14, -128, C.glow, 90, 4);
  b.add(60, 31, -150, hex(0x7cf0e0, 1.2), 2.4);
  b.add(60, 34.5, -150, C.red, 2.2, 2, 0.2);
  // Distant horizon: suburbs and roads beyond the field.
  const rnd = mulberry(11);
  const n = lite ? 260 : 620;
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 420 + Math.pow(rnd(), 0.7) * 1900;
    const x = 300 + Math.cos(a) * r;
    const z = Math.sin(a) * r * 0.9;
    if (Math.abs(z) < 160 && x > -400 && x < 900) continue;
    const c = rnd() < 0.7 ? C.sodium : C.warmWhite;
    b.add(x, 0.5, z, c, 2 + rnd() * 1.5, 3, rnd());
  }
  for (let i = 0; i < 8; i++) b.add(-600 + rnd() * 1800, 20 + rnd() * 40, -500 - rnd() * 900, C.red, 3, 2, rnd());
  return b.done();
}

/* ------------------------------------------------------------------ */
/* Destination city                                                    */
/* ------------------------------------------------------------------ */

export const CITY = { cx: DEST_X - 300, cz: 60, rx: 1500, rz: 1250, rot: 0.21, street: 14 };

/** River of darkness winding across the city. */
export const riverZ = (x: number) => 380 + 230 * Math.sin((x - DEST_X) / 520) + 90 * Math.sin(x / 170);
export const riverHalf = (x: number) => 26 + 8 * Math.sin(x / 90);

function valueNoise(seed: number) {
  const h = (i: number, j: number) => {
    let n = (i * 374761393 + j * 668265263 + seed * 2147483647) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  return (x: number, y: number) => {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const fx = x - i;
    const fy = y - j;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const a = h(i, j) + (h(i + 1, j) - h(i, j)) * u;
    const c = h(i, j + 1) + (h(i + 1, j + 1) - h(i, j + 1)) * u;
    return a + (c - a) * v;
  };
}

export function destinationRunwayLights(lite: boolean): LightData {
  const b = new Builder();
  runway(b, DEST_X0, lite);
  return b.done();
}

export function cityLights(lite: boolean): LightData {
  const b = new Builder();
  const rnd = mulberry(29);
  const noise = valueNoise(5);
  const { cx, cz, rx, rz, rot, street } = CITY;
  const cr = Math.cos(rot);
  const sr = Math.sin(rot);
  const target = lite ? 6000 : 16000;
  const M = Math.floor((rx * 1.15) / street);
  let placed = 0;
  for (let tries = 0; placed < target && tries < target * 10; tries++) {
    const r = rnd();
    const avenue = r < 0.24;
    const scatter = r > 0.9;
    let a: number;
    let c: number;
    if (scatter) {
      a = (rnd() * 2 - 1) * rx * 1.15;
      c = (rnd() * 2 - 1) * rx * 1.15;
    } else {
      let line = Math.round((rnd() * 2 - 1) * M);
      if (avenue) line = Math.round(line / 6) * 6;
      const along = (rnd() * 2 - 1) * rx * 1.15;
      const off = line * street + (rnd() - 0.5) * 1.4;
      if (rnd() < 0.5) {
        a = along;
        c = off;
      } else {
        a = off;
        c = along;
      }
    }
    const x = cx + a * cr - c * sr;
    const z = cz + a * sr + c * cr;
    // Keep the airport and its approach corridor dark.
    if (x > DEST_X - 230 && x < DEST_X + RUNWAY.length + 60 && Math.abs(z) < 140) continue;
    const rv = Math.abs(z - riverZ(x)) < riverHalf(x);
    if (rv && !avenue) continue;
    const e = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2;
    const dens = Math.exp(-e * 1.7) * (0.45 + 0.75 * noise(x / 230, z / 230)) + 0.03;
    if (rnd() > dens + (avenue ? 0.12 : 0)) continue;
    const roll = rnd();
    let col: readonly number[];
    let size: number;
    if (avenue) {
      col = roll < 0.55 ? C.warmWhite : C.sodium;
      size = 2.3 + rnd() * 0.6;
    } else if (scatter) {
      col = roll < 0.5 ? C.warmWhite : roll < 0.9 ? C.sodium : C.coolWhite;
      size = 1.1 + rnd() * 0.8;
    } else {
      col = roll < 0.62 ? C.sodium : roll < 0.9 ? C.warmWhite : roll < 0.98 ? C.coolWhite : C.teal;
      size = 1.4 + rnd() * 0.7;
    }
    b.add(x, scatter ? 0.5 + rnd() * 6 : 0.6, z, col, size, rnd() < 0.08 ? 3 : 0, rnd());
    placed++;
  }
  // Downtown towers: stacks of window light and red obstruction beacons.
  const towers = lite ? 28 : 70;
  for (let i = 0; i < towers; i++) {
    const a = rnd() * Math.PI * 2;
    const r = Math.pow(rnd(), 1.5) * 380;
    const x = cx + 200 + Math.cos(a) * r;
    const z = cz - 160 + Math.sin(a) * r;
    if (Math.abs(z - riverZ(x)) < riverHalf(x) + 10) continue;
    const h = 18 + rnd() * 55;
    for (let y = 3; y < h; y += 3.2) {
      if (rnd() < 0.35) continue;
      b.add(x + (rnd() - 0.5) * 3, y, z + (rnd() - 0.5) * 3, rnd() < 0.7 ? C.warmWhite : C.coolWhite, 1.2, 0);
    }
    if (rnd() < 0.6) b.add(x, h + 1.5, z, C.red, 2.6, 2, rnd());
  }
  // A soft orange bloom over the densest districts.
  for (let i = 0; i < 14; i++) {
    const a = rnd() * Math.PI * 2;
    const r = rnd() * 700;
    b.add(cx + Math.cos(a) * r, 30, cz + Math.sin(a) * r, C.glow, 420 + rnd() * 260, 4);
  }
  return b.done();
}
