"use client";

import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";

/**
 * The Duskline wide-body, built procedurally so it stays identical from every
 * camera angle and needs no model download.
 *
 * Axes: nose points +X, starboard is +Z, up is +Y. One unit ≈ 4.8 m.
 * The fuselage carries a painted livery texture (windows, doors, cheatline,
 * cockpit glass, raked red tail cone) plus matching emissive and
 * metal/roughness maps, under a clear-coat paint shader.
 */
export type AircraftVariant = "widebody" | "narrowbody" | "jumbo" | "superjumbo";

type Spec = {
  L: number;
  R: number;
  /** Vertical/horizontal ratio of the cross-section (double-deckers are tall). */
  ry: number;
  tail: number;
  nose: number;
  /** 747-style upper-deck hump: extra crown height over [from, to] of the length. */
  hump?: { h: number; from: number; to: number };
  main: WingSpec;
  mainOrigin: THREE.Vector3;
  stab: WingSpec;
  stabOrigin: THREE.Vector3;
  fin: WingSpec;
  finOrigin: THREE.Vector3;
  /** Engine stations as fractions of the semispan. */
  engines: number[];
  engineScale: number;
  fairing: { pos: [number, number, number]; scale: [number, number, number] };
  /** Window rows as heights above the centreline (in radii), with their span along the body. */
  windows: { h: number; from: number; to: number }[];
  sharklet?: number;
};

const deg = THREE.MathUtils.degToRad;

/* ------------------------------------------------------------------ */
/* Fuselage                                                            */
/* ------------------------------------------------------------------ */

function radiusAt(t: number, s: Spec) {
  const TAIL = s.tail;
  const NOSE = s.nose;
  if (t < TAIL) {
    const k = t / TAIL;
    return 0.11 + 0.89 * Math.pow(Math.sin((k * Math.PI) / 2), 0.9);
  }
  if (t > 1 - NOSE) {
    const k = (t - (1 - NOSE)) / NOSE;
    return Math.pow(Math.max(0, 1 - Math.pow(k, 2.15)), 0.5);
  }
  return 1;
}

function centerYAt(t: number, s: Spec) {
  const r = radiusAt(t, s);
  if (t < s.tail) return (1 - r) * s.R * s.ry * 0.88; // upswept tail, flat crown
  if (t > 1 - s.nose) return -(1 - r) * s.R * 0.38; // slightly drooped nose
  return 0;
}

const sstep = (a: number, b: number, v: number) => THREE.MathUtils.smoothstep(v, a, b);
function humpAt(t: number, s: Spec) {
  if (!s.hump) return 1;
  const { h, from, to } = s.hump;
  return 1 + h * sstep(from, from + 0.1, t) * (1 - sstep(to - 0.07, to, t));
}

function buildFuselage(s: Spec) {
  const { L, R } = s;
  const NX = 240;
  const NR = 80;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= NX; i++) {
    // Denser rings at nose and tail where the curvature lives.
    const u = i / NX;
    const t = u - (Math.sin(u * Math.PI * 2) / (Math.PI * 2)) * 0.55;
    const x = t * L - L / 2;
    const r = Math.max(radiusAt(t, s), 0.0005) * R;
    const cy = centerYAt(t, s);
    const hump = humpAt(t, s);
    for (let j = 0; j <= NR; j++) {
      const v = j / NR;
      const th = v * Math.PI * 2; // 0 = crown, π/2 = starboard, π = belly
      const c = Math.cos(th);
      pos.push(x, cy + r * s.ry * c * (c > 0 ? hump : 1), r * Math.sin(th));
      uv.push(t, 1 - v);
    }
  }
  for (let i = 0; i < NX; i++) {
    for (let j = 0; j < NR; j++) {
      const a = i * (NR + 1) + j;
      const b = a + NR + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* ------------------------------------------------------------------ */
/* Livery texture                                                      */
/* ------------------------------------------------------------------ */

const TEX_W = 4096;
const TEX_H = 1024;
/** Angle around the fuselage (0 crown, π/2 starboard) → canvas y. */
const vy = (theta: number) => (theta / (Math.PI * 2)) * TEX_H;
const ux = (t: number) => t * TEX_W;

/** θ where the surface sits `h` radii above the centreline on a side. */
const thetaAt = (h: number, side: 1 | -1) => {
  const a = Math.acos(Math.max(-1, Math.min(1, h)));
  return side === 1 ? a : Math.PI * 2 - a;
};

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function makeLivery(spec: Spec) {
  const color = document.createElement("canvas");
  color.width = TEX_W;
  color.height = TEX_H;
  const glow = document.createElement("canvas");
  glow.width = TEX_W / 2;
  glow.height = TEX_H / 2;
  const mr = document.createElement("canvas");
  mr.width = TEX_W / 2;
  mr.height = TEX_H / 2;
  const c = color.getContext("2d")!;
  const g = glow.getContext("2d")!;
  const m = mr.getContext("2d")!;

  // Base paint: deep Duskline navy with a faint lighter crown.
  const base = c.createLinearGradient(0, 0, 0, TEX_H);
  base.addColorStop(0, "#26306a");
  base.addColorStop(0.25, "#1d2658");
  base.addColorStop(0.5, "#161d45");
  base.addColorStop(0.75, "#1d2658");
  base.addColorStop(1, "#26306a");
  c.fillStyle = base;
  c.fillRect(0, 0, TEX_W, TEX_H);
  g.fillStyle = "#000";
  g.fillRect(0, 0, glow.width, glow.height);
  // metal/roughness: G = roughness, B = metalness
  m.fillStyle = "rgb(0, 70, 110)";
  m.fillRect(0, 0, mr.width, mr.height);

  // Raked red tail cone, edged in gold.
  for (const side of [1, -1] as const) {
    c.save();
    c.beginPath();
    const steps = 48;
    for (let k = 0; k <= steps; k++) {
      const th = side === 1 ? (k / steps) * Math.PI : Math.PI + (k / steps) * Math.PI;
      const tb = 0.135 + 0.055 * Math.cos(th);
      const p = [ux(tb), vy(th)];
      if (k === 0) c.moveTo(p[0], p[1]);
      else c.lineTo(p[0], p[1]);
    }
    c.lineTo(0, vy(side === 1 ? Math.PI : Math.PI * 2));
    c.lineTo(0, vy(side === 1 ? 0 : Math.PI));
    c.closePath();
    c.fillStyle = "#cf4a3e";
    c.fill();
    c.lineWidth = 7;
    c.strokeStyle = "#d8b483";
    c.stroke();
    c.restore();
  }
  m.fillStyle = "rgb(0, 80, 60)";
  m.fillRect(0, 0, ux(0.19) / 2, mr.height);

  for (const side of [1, -1] as const) {
    // Gold cheatline: runs under the windows and lifts toward the tail.
    const line = (h: number, w: number, from: number, to: number, lift: number) => {
      c.beginPath();
      const steps = 120;
      for (let k = 0; k <= steps; k++) {
        const t = from + ((to - from) * k) / steps;
        const rise = Math.pow(Math.max(0, (0.32 - t) / 0.32), 1.6) * lift;
        const p = [ux(t), vy(thetaAt(h + rise, side))];
        if (k === 0) c.moveTo(p[0], p[1]);
        else c.lineTo(p[0], p[1]);
      }
      c.lineWidth = w;
      c.strokeStyle = "#e2bf8d";
      c.stroke();
      m.save();
      m.scale(0.5, 0.5);
      m.beginPath();
      for (let k = 0; k <= steps; k++) {
        const t = from + ((to - from) * k) / steps;
        const rise = Math.pow(Math.max(0, (0.32 - t) / 0.32), 1.6) * lift;
        const p = [ux(t), vy(thetaAt(h + rise, side))];
        if (k === 0) m.moveTo(p[0], p[1]);
        else m.lineTo(p[0], p[1]);
      }
      m.lineWidth = w + 2;
      m.strokeStyle = "rgb(0, 60, 255)";
      m.stroke();
      m.restore();
    };
    line(0.06, 9, 0.2, 0.975, 0.55);
    line(0.0, 3, 0.24, 0.94, 0.5);

    // Cabin windows: constant physical pitch, so short jets get fewer.
    const pitch = (0.0086 * 13) / spec.L;
    const wh = vy(0.11 * (0.72 / spec.R) ** 0.5);
    const ww = Math.round(13 * (13 / spec.L));
    for (const row of spec.windows) {
      const th = thetaAt(row.h, side);
      for (let t = row.from; t < row.to; t += pitch) {
        const near = (d: number) => Math.abs(t - d) < pitch * 1.3;
        if (near(0.47) || near(0.7) || near(0.865)) continue; // doors
        if (t > 0.535 && t < 0.565) continue; // over-wing exit spacing
        const x = ux(t) - ww / 2;
        const y = vy(th) - wh / 2;
        c.fillStyle = "#0b0e1d";
        roundRect(c, x - 2, y - 2, ww + 4, wh + 4, 8);
        c.fillStyle = "#3a3346";
        roundRect(c, x, y, ww, wh, 6);
        g.fillStyle = "#ffcf96";
        roundRect(g, x / 2, y / 2, ww / 2, wh / 2, 3);
      }
    }

    // Door outlines.
    c.strokeStyle = "rgba(150, 160, 215, 0.35)";
    c.lineWidth = 2;
    for (const d of [0.25, 0.47, 0.7, 0.865]) {
      const top = vy(thetaAt(0.62, side));
      const bot = vy(thetaAt(-0.18, side));
      const y = Math.min(top, bot);
      c.beginPath();
      c.roundRect(ux(d) - 11, y, 22, Math.abs(bot - top), 7);
      c.stroke();
    }

    // Cockpit glass.
    const cockpit = (t0: number, t1: number, h0: number, h1: number) => {
      c.fillStyle = "#07090f";
      c.beginPath();
      c.moveTo(ux(t0), vy(thetaAt(h0, side)));
      c.lineTo(ux(t1), vy(thetaAt(h0 + 0.06, side)));
      c.lineTo(ux(t1) - 6, vy(thetaAt(h1, side)));
      c.lineTo(ux(t0) + 10, vy(thetaAt(h1 - 0.05, side)));
      c.closePath();
      c.fill();
    };
    cockpit(0.952, 0.968, 0.42, 0.66);
    cockpit(0.97, 0.982, 0.5, 0.86);
  }

  // Windscreen: two panes either side of a centre post.
  for (const side of [1, -1] as const) {
    const y0 = vy(thetaAt(0.93, side));
    const y1 = vy(thetaAt(0.5, side));
    c.fillStyle = "#07090f";
    c.beginPath();
    c.roundRect(ux(0.977), Math.min(y0, y1), ux(0.0105), Math.abs(y1 - y0), 6);
    c.fill();
  }

  // Wordmark, both sides (port side is painted rotated so it reads correctly).
  for (const side of [1, -1] as const) {
    c.save();
    const t = 0.72;
    const y = vy(thetaAt(0.62, side));
    c.translate(ux(t), y);
    if (side === -1) c.rotate(Math.PI);
    c.scale(1, 0.72); // texel aspect correction
    c.font = "500 54px Georgia, 'Times New Roman', serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = "rgba(226, 191, 141, 0.92)";
    c.fillText("D U S K L I N E", 0, 0);
    c.restore();
  }

  const mk = (cv: HTMLCanvasElement, srgb: boolean) => {
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = 8;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  };
  return { map: mk(color, true), glow: mk(glow, true), mr: mk(mr, false) };
}

/* ------------------------------------------------------------------ */
/* Lifting surfaces                                                    */
/* ------------------------------------------------------------------ */

type WingSpec = {
  span: number;
  root: number;
  kink?: { at: number; chord: number };
  tip: number;
  sweep: number; // leading-edge sweep, radians
  dihedral: number; // radians
  flex?: number; // upward bend at the tip (787 style)
  thick: [number, number];
  rake?: number; // extra LE sweep over the last 10 %
  rootZ?: number;
};

function chordAt(s: number, w: WingSpec) {
  if (w.kink && s < w.kink.at) return THREE.MathUtils.lerp(w.root, w.kink.chord, s / w.kink.at);
  const s0 = w.kink?.at ?? 0;
  const c0 = w.kink?.chord ?? w.root;
  return THREE.MathUtils.lerp(c0, w.tip, (s - s0) / (1 - s0));
}

/** Airfoil-section wing: span along +Z (or −Z), chord toward −X. */
function buildWing(w: WingSpec, side: 1 | -1) {
  const NS = 36;
  const NA = 18; // points per surface
  const ring = NA * 2;
  const pos: number[] = [];
  const idx: number[] = [];
  const rootZ = w.rootZ ?? 0;
  for (let i = 0; i <= NS; i++) {
    const s = i / NS;
    const zSpan = s * w.span;
    let le = -zSpan * Math.tan(w.sweep);
    let c = chordAt(s, w);
    if (w.rake && s > 0.88) {
      const k = (s - 0.88) / 0.12;
      le -= k * k * w.rake;
      c = Math.max(c - k * k * w.rake * 0.85, c * 0.35);
    }
    const y = zSpan * Math.tan(w.dihedral) + (w.flex ?? 0) * s * s;
    const tk = THREE.MathUtils.lerp(w.thick[0], w.thick[1], s) * c;
    for (let k = 0; k < ring; k++) {
      // upper: TE → LE, lower: LE → TE (cosine spacing).
      const upper = k < NA;
      const a = upper ? 1 - k / (NA - 1) : (k - NA) / (NA - 1);
      const xc = 0.5 - 0.5 * Math.cos(a * Math.PI);
      const yt =
        5 * (0.2969 * Math.sqrt(xc) - 0.126 * xc - 0.3516 * xc * xc + 0.2843 * xc ** 3 - 0.1036 * xc ** 4);
      const camber = 0.035 * Math.sin(xc * Math.PI);
      const yy = (upper ? yt : -yt) * tk + camber * tk;
      pos.push(le - xc * c, y + yy, side * (rootZ + zSpan));
    }
  }
  for (let i = 0; i < NS; i++) {
    for (let k = 0; k < ring; k++) {
      const a = i * ring + k;
      const b = i * ring + ((k + 1) % ring);
      const a2 = a + ring;
      const b2 = b + ring;
      if (side === 1) idx.push(a, a2, b, b, a2, b2);
      else idx.push(a, b, a2, b, b2, a2);
    }
  }
  // Tip cap.
  const tipStart = NS * ring;
  const centre = pos.length / 3;
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (let k = 0; k < ring; k++) {
    cx += pos[(tipStart + k) * 3];
    cy += pos[(tipStart + k) * 3 + 1];
    cz += pos[(tipStart + k) * 3 + 2];
  }
  pos.push(cx / ring, cy / ring, cz / ring);
  for (let k = 0; k < ring; k++) {
    const a = tipStart + k;
    const b = tipStart + ((k + 1) % ring);
    if (side === 1) idx.push(a, centre, b);
    else idx.push(a, b, centre);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Point on a wing's leading edge / chord at span fraction s. */
function wingPoint(w: WingSpec, s: number, chordFrac: number) {
  const zSpan = s * w.span;
  const le = -zSpan * Math.tan(w.sweep);
  const c = chordAt(s, w);
  const y = zSpan * Math.tan(w.dihedral) + (w.flex ?? 0) * s * s;
  return new THREE.Vector3(le - chordFrac * c, y, (w.rootZ ?? 0) + zSpan);
}

/* ------------------------------------------------------------------ */
/* Engine                                                              */
/* ------------------------------------------------------------------ */

const NACELLE_LEN = 2.15;
function buildNacelle() {
  const p = [
    [0.22, 0],
    [0.3, 0.18],
    [0.36, 0.45],
    [0.405, 0.95],
    [0.425, 1.45],
    [0.42, 1.8],
    [0.405, 2.02],
    [0.385, 2.12],
    [0.36, 2.15],
    [0.338, 2.13],
    [0.33, 2.05],
    [0.325, 1.85],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(p, 72);
  g.rotateZ(-Math.PI / 2); // axis Y → X (intake toward +X)
  g.translate(-NACELLE_LEN / 2, 0, 0);
  return g;
}

function buildCore() {
  const p = [
    [0.0, -0.32],
    [0.1, -0.18],
    [0.2, 0.0],
    [0.23, 0.12],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(p, 48);
  g.rotateZ(-Math.PI / 2);
  g.translate(-NACELLE_LEN / 2, 0, 0);
  return g;
}

function buildSpinner() {
  const p = [
    [0.0, 0.2],
    [0.05, 0.17],
    [0.1, 0.09],
    [0.12, 0.0],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(p, 40);
  g.rotateZ(-Math.PI / 2);
  return g;
}

type Mats = ReturnType<typeof useMaterials>;

function Engine({ side, mats, geo, spec, at }: { side: 1 | -1; mats: Mats; geo: EngineGeo; spec: Spec; at: number }) {
  const fan = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (fan.current) fan.current.rotation.x += dt * 9 * side;
  });
  // Hung under the wing, intake well ahead of the leading edge.
  const k = spec.engineScale;
  const wp = wingPoint(spec.main, at, 0.25).add(spec.mainOrigin);
  const z = side * wp.z;
  const y = wp.y - 0.56 * k;
  const x = wp.x + 0.62 * k;
  return (
    <group position={[x, y, z]} scale={k}>
      <mesh geometry={geo.nacelle} material={mats.nacelle} castShadow receiveShadow />
      <mesh position={[NACELLE_LEN / 2 - 0.012, 0, 0]} rotation={[0, Math.PI / 2, 0]} material={mats.chrome}>
        <torusGeometry args={[0.358, 0.026, 16, 72]} />
      </mesh>
      {/* fan face */}
      <group ref={fan} position={[NACELLE_LEN / 2 - 0.3, 0, 0]}>
        <mesh rotation={[0, Math.PI / 2, 0]} material={mats.dark}>
          <circleGeometry args={[0.33, 48]} />
        </mesh>
        <instancedMesh args={[geo.blade, mats.blade, 22]} ref={(m) => m && layBlades(m)} />
        <mesh geometry={geo.spinner} material={mats.chrome} />
      </group>
      <mesh geometry={geo.core} material={mats.exhaust} />
      {/* pylon */}
      <mesh position={[-0.25, 0.42, 0]} rotation={[0, 0, 0.06]} material={mats.wing} castShadow>
        <boxGeometry args={[1.7, 0.32, 0.075]} />
      </mesh>
    </group>
  );
}

function layBlades(m: THREE.InstancedMesh) {
  const o = new THREE.Object3D();
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    o.position.set(0.01, Math.cos(a) * 0.2, Math.sin(a) * 0.2);
    o.rotation.set(a + 0.5, 0, 0);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
  }
  m.instanceMatrix.needsUpdate = true;
}

type EngineGeo = { nacelle: THREE.BufferGeometry; core: THREE.BufferGeometry; spinner: THREE.BufferGeometry; blade: THREE.BufferGeometry };

/* ------------------------------------------------------------------ */
/* Materials                                                           */
/* ------------------------------------------------------------------ */

function useMaterials(spec: Spec) {
  return useMemo(() => {
    const livery = makeLivery(spec);
    const body = new THREE.MeshPhysicalMaterial({
      map: livery.map,
      metalnessMap: livery.mr,
      roughnessMap: livery.mr,
      emissiveMap: livery.glow,
      emissive: new THREE.Color("#ffffff"),
      emissiveIntensity: 0.85,
      metalness: 1,
      roughness: 1,
      clearcoat: 1,
      clearcoatRoughness: 0.07,
      envMapIntensity: 1.25,
    });
    const paint = (color: string) =>
      new THREE.MeshPhysicalMaterial({
        color,
        metalness: 0.42,
        roughness: 0.3,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.25,
      });
    return {
      body,
      belly: paint("#1b2353"),
      nacelle: paint("#1c2659"),
      tail: new THREE.MeshPhysicalMaterial({
        color: "#cf4a3e",
        metalness: 0.2,
        roughness: 0.32,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.1,
      }),
      wing: new THREE.MeshPhysicalMaterial({
        color: "#e4e0e2",
        metalness: 0.38,
        roughness: 0.34,
        clearcoat: 0.6,
        clearcoatRoughness: 0.15,
        envMapIntensity: 1.15,
      }),
      chrome: new THREE.MeshStandardMaterial({ color: "#efe6da", metalness: 1, roughness: 0.12, envMapIntensity: 1.6 }),
      dark: new THREE.MeshStandardMaterial({ color: "#0c0e16", metalness: 0.4, roughness: 0.55 }),
      blade: new THREE.MeshStandardMaterial({ color: "#8a8f9c", metalness: 0.9, roughness: 0.3 }),
      exhaust: new THREE.MeshStandardMaterial({ color: "#3b3c44", metalness: 0.85, roughness: 0.38 }),
      gold: new THREE.MeshStandardMaterial({ color: "#e2bf8d", metalness: 1, roughness: 0.22 }),
      navRed: new THREE.MeshBasicMaterial({ color: new THREE.Color("#ff3b2f").multiplyScalar(3), toneMapped: false }),
      navGreen: new THREE.MeshBasicMaterial({ color: new THREE.Color("#3dff8a").multiplyScalar(3), toneMapped: false }),
      strobe: new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffffff"), toneMapped: false, transparent: true }),
    };
  }, [spec]);
}

/* ------------------------------------------------------------------ */
/* Assembly                                                            */
/* ------------------------------------------------------------------ */

const SPECS: Record<AircraftVariant, Spec> = {
  // Duskline flagship: 787-class twin with raked, flexing wings.
  widebody: {
    L: 13, R: 0.72, ry: 1.03, tail: 0.27, nose: 0.115,
    main: { span: 6.85, root: 2.75, kink: { at: 0.3, chord: 1.55 }, tip: 0.34, sweep: deg(31), dihedral: deg(5), flex: 0.38, thick: [0.15, 0.1], rake: 0.75, rootZ: 0.25 },
    mainOrigin: new THREE.Vector3(1.25, -0.44, 0),
    stab: { span: 2.45, root: 1.45, tip: 0.5, sweep: deg(36), dihedral: deg(6), thick: [0.11, 0.09], rootZ: 0.1 },
    stabOrigin: new THREE.Vector3(-4.35, 0.18, 0),
    fin: { span: 2.55, root: 2.35, tip: 0.8, sweep: deg(40), dihedral: 0, thick: [0.12, 0.1] },
    finOrigin: new THREE.Vector3(-3.85, 0.5, 0),
    engines: [0.33], engineScale: 1,
    fairing: { pos: [-0.15, -0.5, 0], scale: [2.9, 0.42, 0.66] },
    windows: [{ h: 0.3, from: 0.285, to: 0.87 }],
  },
  // Single-aisle twinjet with sharklets.
  narrowbody: {
    L: 9.4, R: 0.48, ry: 1.05, tail: 0.29, nose: 0.12,
    main: { span: 4.3, root: 1.95, kink: { at: 0.32, chord: 1.05 }, tip: 0.36, sweep: deg(26), dihedral: deg(6), flex: 0.06, thick: [0.14, 0.11], rootZ: 0.18 },
    mainOrigin: new THREE.Vector3(0.8, -0.31, 0),
    stab: { span: 1.7, root: 1.05, tip: 0.38, sweep: deg(32), dihedral: deg(6), thick: [0.11, 0.09], rootZ: 0.08 },
    stabOrigin: new THREE.Vector3(-3.15, 0.12, 0),
    fin: { span: 1.85, root: 1.75, tip: 0.62, sweep: deg(38), dihedral: 0, thick: [0.12, 0.1] },
    finOrigin: new THREE.Vector3(-2.85, 0.34, 0),
    engines: [0.34], engineScale: 0.68,
    fairing: { pos: [-0.1, -0.34, 0], scale: [2.0, 0.28, 0.44] },
    windows: [{ h: 0.3, from: 0.27, to: 0.87 }],
    sharklet: 0.55,
  },
  // Four-engine jumbo with the upper-deck hump.
  jumbo: {
    L: 14, R: 0.74, ry: 1.03, tail: 0.26, nose: 0.1,
    hump: { h: 0.4, from: 0.62, to: 0.985 },
    main: { span: 7.1, root: 3.1, kink: { at: 0.3, chord: 1.75 }, tip: 0.45, sweep: deg(37), dihedral: deg(6), flex: 0.18, thick: [0.13, 0.09], rake: 0.45, rootZ: 0.25 },
    mainOrigin: new THREE.Vector3(1.05, -0.47, 0),
    stab: { span: 2.75, root: 1.65, tip: 0.55, sweep: deg(38), dihedral: deg(7), thick: [0.11, 0.09], rootZ: 0.1 },
    stabOrigin: new THREE.Vector3(-4.8, 0.2, 0),
    fin: { span: 2.95, root: 2.55, tip: 0.85, sweep: deg(45), dihedral: 0, thick: [0.12, 0.1] },
    finOrigin: new THREE.Vector3(-4.3, 0.52, 0),
    engines: [0.31, 0.6], engineScale: 0.84,
    fairing: { pos: [-0.2, -0.52, 0], scale: [3.1, 0.42, 0.68] },
    windows: [
      { h: 0.3, from: 0.27, to: 0.9 },
      { h: 0.8, from: 0.73, to: 0.9 },
    ],
  },
  // Full-length double-decker.
  superjumbo: {
    L: 14.2, R: 0.78, ry: 1.3, tail: 0.25, nose: 0.1,
    main: { span: 7.7, root: 3.7, kink: { at: 0.3, chord: 2.0 }, tip: 0.55, sweep: deg(33), dihedral: deg(5), flex: 0.14, thick: [0.13, 0.09], rootZ: 0.3 },
    mainOrigin: new THREE.Vector3(1.4, -0.64, 0),
    stab: { span: 3.05, root: 2.0, tip: 0.7, sweep: deg(35), dihedral: deg(5), thick: [0.11, 0.09], rootZ: 0.1 },
    stabOrigin: new THREE.Vector3(-4.75, 0.1, 0),
    fin: { span: 3.0, root: 2.8, tip: 0.9, sweep: deg(42), dihedral: 0, thick: [0.12, 0.1] },
    finOrigin: new THREE.Vector3(-4.25, 0.8, 0),
    engines: [0.28, 0.56], engineScale: 0.9,
    fairing: { pos: [-0.2, -0.72, 0], scale: [3.5, 0.5, 0.76] },
    windows: [
      { h: 0.12, from: 0.26, to: 0.9 },
      { h: 0.62, from: 0.3, to: 0.9 },
    ],
    sharklet: 0.45,
  },
};

/** Wingtip position (starboard) in Airliner space, for contrails. */
export function wingtipOf(variant: AircraftVariant): [number, number, number] {
  const s = SPECS[variant];
  const p = wingPoint(s.main, 1, 0.5).add(s.mainOrigin);
  return [p.x - (s.main.rake ?? 0), p.y, p.z];
}

export function Airliner({ variant = "widebody" }: { variant?: AircraftVariant }) {
  const spec = SPECS[variant];
  const { L, main: MAIN, mainOrigin: MAIN_ORIGIN, stab: STAB, stabOrigin: STAB_ORIGIN, fin: FIN, finOrigin: FIN_ORIGIN } = spec;
  const group = useRef<THREE.Group>(null);
  const strobes = useRef<THREE.Group>(null);
  const mats = useMaterials(spec);
  const geo = useMemo(() => {
    const finR = buildWing(FIN, 1);
    finR.rotateX(-Math.PI / 2); // span +Z → +Y
    const blade = new THREE.BoxGeometry(0.012, 0.25, 0.07);
    return {
      fuselage: buildFuselage(spec),
      wingR: buildWing(MAIN, 1),
      wingL: buildWing(MAIN, -1),
      stabR: buildWing(STAB, 1),
      stabL: buildWing(STAB, -1),
      fin: finR,
      engine: { nacelle: buildNacelle(), core: buildCore(), spinner: buildSpinner(), blade },
    };
  }, [spec, FIN, MAIN, STAB]);

  // Flap-track fairings under each wing's trailing edge.
  const fairings = useMemo(() => {
    const out: { p: THREE.Vector3; side: 1 | -1 }[] = [];
    for (const s of [0.16, 0.44, 0.6, 0.74]) {
      const p = wingPoint(MAIN, s, 0.92).add(MAIN_ORIGIN);
      out.push({ p, side: 1 }, { p: p.clone().setZ(-p.z), side: -1 });
    }
    return out;
  }, [MAIN, MAIN_ORIGIN]);

  const tipR = wingPoint(MAIN, 1, 0.2).add(MAIN_ORIGIN);
  tipR.x -= MAIN.rake ?? 0;

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (group.current) {
      group.current.position.y = Math.sin(t * 0.55) * 0.06;
      group.current.rotation.x = Math.sin(t * 0.4) * 0.014;
      group.current.rotation.z = Math.sin(t * 0.33 + 1) * 0.007;
    }
    if (strobes.current) {
      const phase = t % 1.6;
      strobes.current.visible = phase < 0.06 || (phase > 0.16 && phase < 0.21);
    }
  });

  return (
    <group ref={group}>
      <mesh geometry={geo.fuselage} material={mats.body} castShadow receiveShadow />

      {/* Wing-to-body fairing */}
      <mesh position={spec.fairing.pos} scale={spec.fairing.scale} material={mats.belly} castShadow receiveShadow>
        <sphereGeometry args={[1, 48, 24]} />
      </mesh>

      <group position={MAIN_ORIGIN}>
        <mesh geometry={geo.wingR} material={mats.wing} castShadow receiveShadow />
        <mesh geometry={geo.wingL} material={mats.wing} castShadow receiveShadow />
      </group>
      {fairings.map(({ p }, i) => (
        <mesh key={i} position={[p.x + 0.02, p.y - 0.05, p.z]} rotation={[0, 0, Math.PI / 2]} material={mats.wing} castShadow>
          <capsuleGeometry args={[0.04, 0.42, 6, 12]} />
        </mesh>
      ))}

      {spec.engines.map((at) =>
        ([1, -1] as const).map((side) => <Engine key={`${at}${side}`} side={side} at={at} spec={spec} mats={mats} geo={geo.engine} />)
      )}
      {spec.sharklet &&
        ([1, -1] as const).map((side) => (
          <mesh
            key={side}
            geometry={geo.fin}
            material={mats.tail}
            position={[tipR.x + 0.05, tipR.y - 0.02, side * (tipR.z - 0.02)]}
            rotation={[side * -0.25, 0, 0]}
            scale={[0.2, (spec.sharklet ?? 0) / FIN.span, 0.2]}
          />
        ))}

      <group position={STAB_ORIGIN}>
        <mesh geometry={geo.stabR} material={mats.wing} castShadow receiveShadow />
        <mesh geometry={geo.stabL} material={mats.wing} castShadow receiveShadow />
      </group>
      <mesh geometry={geo.fin} position={FIN_ORIGIN} material={mats.tail} castShadow receiveShadow />

      {/* Navigation lights: red port, green starboard, white strobes. */}
      <mesh position={[tipR.x, tipR.y, tipR.z]} material={mats.navGreen}>
        <sphereGeometry args={[0.035, 12, 8]} />
      </mesh>
      <mesh position={[tipR.x, tipR.y, -tipR.z]} material={mats.navRed}>
        <sphereGeometry args={[0.035, 12, 8]} />
      </mesh>
      <group ref={strobes}>
        {[1, -1].map((s) => (
          <mesh key={s} position={[tipR.x - 0.08, tipR.y, s * tipR.z]} material={mats.strobe}>
            <sphereGeometry args={[0.05, 12, 8]} />
          </mesh>
        ))}
        <mesh position={[-L / 2 + 0.02, centerYAt(0, spec) + 0.02, 0]} material={mats.strobe}>
          <sphereGeometry args={[0.04, 12, 8]} />
        </mesh>
      </group>
    </group>
  );
}
