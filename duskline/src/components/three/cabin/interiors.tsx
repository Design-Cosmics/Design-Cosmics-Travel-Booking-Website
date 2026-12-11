"use client";

import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import type { CabinId } from "@/lib/api";
import { mulberry, type CabinMaterials } from "./materials";
import { KitInstances, RBox, Rib, Shell, StarSphere, type Kit, type Placement, type ShellSpec } from "./kit";

/**
 * The four Duskline interiors. Coordinates: metres, floor at y = 0,
 * the nose is toward −z, starboard (night side) is +x.
 */

export type HotspotDef = { id: string; at: [number, number, number]; title: string; body: string; door?: boolean };

export type CabinDef = {
  spec: ShellSpec;
  /** Camera: aisle x, eye height, z at the start/end of the walk, base pitch. */
  cam: { x: number; eye: number; z0: number; z1: number; pitch: number };
  hotspots: HotspotDef[];
};

/* ----------------------------- layouts ----------------------------- */

const ECO = { pitch: 0.79, z0: -0.3, xs: [-2.42, -1.95, -1.48, -0.47, 0, 0.47, 1.48, 1.95, 2.42], aisles: [-0.975, 0.975] };
const PRE = { pitch: 0.97, z0: -0.4, xs: [-2.38, -1.66, -0.6, 0, 0.6, 1.66, 2.38], aisles: [-1.13, 1.13] };
const FST = { pitch: 2.2, z0: -1.2, aisles: [-1.3, 1.3] };

const ecoZ = (i: number) => ECO.z0 - i * ECO.pitch;
const preZ = (i: number) => PRE.z0 - i * PRE.pitch;
const fstZ = (i: number) => FST.z0 - i * FST.pitch;

const MAIN_WIN = { y: 1.25, hw: 0.155, hh: 0.225, r: 0.14, pitch: 0.53, offset: 0 };

export function cabinDef(id: CabinId, mobile: boolean): CabinDef {
  switch (id) {
    case "economy": {
      const rows = mobile ? 13 : 18;
      return {
        spec: {
          cy: 1.25, R: 2.9, wallTop: 2.56, zBack: 1.9, zFront: ecoZ(rows - 1) - 1.0,
          win: MAIN_WIN,
          bins: { x0: 1.45, x1: 2.64, y0: 1.72, y1: 2.22, centre: { hw: 0.72, y0: 1.98, y1: 2.34 } },
          ceilingY: 2.5, aisles: ECO.aisles, seed: 2,
        },
        cam: { x: -0.975, eye: 1.6, z0: 1.4, z1: ecoZ(rows - 1) + 3.2, pitch: -0.07 },
        hotspots: [
          { id: "headrest", at: [-0.47, 1.3, ecoZ(0) + 0.2], title: "Cognac leather headrest", body: "Vegetable-tanned, six-way adjustable wings. It softens a little more every flight." },
          { id: "screen", at: [-1.48, 0.96, ecoZ(1) + 0.33], title: "13″ seat-back screen", body: "4K, glare-free, with a live dusk map that follows the terminator line home." },
          { id: "wool", at: [0, 0.62, ecoZ(2) + 0.05], title: "Navy herringbone wool", body: "Woven in Yorkshire from a flame-safe wool blend. 31″ pitch, 18.4″ between the arms." },
          { id: "path", at: [-0.975 + 0.27, 0.05, ecoZ(4)], title: "Gold path lights", body: "The aisle glows like a runway after dinner, at 2700 K and never brighter than a candle." },
        ],
      };
    }
    case "premium": {
      const rows = mobile ? 8 : 11;
      return {
        spec: {
          cy: 1.25, R: 2.9, wallTop: 2.56, zBack: 1.9, zFront: preZ(rows - 1) - 1.0,
          win: MAIN_WIN,
          bins: { x0: 1.4, x1: 2.64, y0: 1.75, y1: 2.24, centre: { hw: 0.85, y0: 2.0, y1: 2.35 } },
          ceilingY: 2.5, aisles: PRE.aisles, seed: 4,
        },
        cam: { x: -1.13, eye: 1.6, z0: 1.4, z1: preZ(rows - 1) + 3.4, pitch: -0.08 },
        hotspots: [
          { id: "table", at: [-2.02, 0.74, preZ(0) - 0.05], title: "Walnut side table", body: "Book-matched American walnut, wide enough for a glass of wine and a paperback." },
          { id: "lamp", at: [-2.02, 1.05, preZ(1) + 0.15], title: "Your own reading lamp", body: "A brass gooseneck at 2700 K, dimmable to a glow so the cabin stays dusk." },
          { id: "cradle", at: [-0.6, 1.42, preZ(0) + 0.3], title: "Cradle recline · 8″", body: "The seat slides forward as it reclines, so you never lean into the guest behind." },
          { id: "legrest", at: [-1.66, 0.42, preZ(2) - 0.4], title: "Calf rest + footrest", body: "38″ of pitch with a calf rest that rises to meet you." },
        ],
      };
    }
    case "first": {
      const rows = mobile ? 4 : 5;
      return {
        spec: {
          cy: 1.25, R: 2.9, wallTop: 2.56, zBack: 1.9, zFront: fstZ(rows - 1) - 1.6,
          win: { ...MAIN_WIN, pitch: 0.733 },
          bins: { x0: 1.7, x1: 2.64, y0: 1.86, y1: 2.3 },
          ceilingY: 2.55, aisles: FST.aisles, seed: 6,
        },
        cam: { x: -1.3, eye: 1.64, z0: 1.6, z1: fstZ(rows - 1) + 2.8, pitch: -0.12 },
        hotspots: [
          { id: "door", door: true, at: [-1.57, 1.25, fstZ(1) + 0.3], title: "Closing suite door", body: "A walnut door with an ivory leather panel glides shut on a soft-close track." },
          { id: "bed", at: [-2.15, 0.55, fstZ(0) - 0.6], title: "80″ flat bed", body: "Seat and ottoman meet in a fully flat bed, turned down with linen while you dine." },
          { id: "lamp", at: [-1.78, 1.1, fstZ(0) + 0.62], title: "Brass table lamp", body: "Spun brass with a linen shade, the first light you see when you board." },
          { id: "walls", at: [-0.5, 1.5, fstZ(0) + 1.0], title: "Walnut + ivory walls", body: "1.45 m walls in walnut with hand-stitched ivory leather and a brushed-brass rail." },
        ],
      };
    }
    case "observatory":
      return {
        spec: {
          cy: 0.9, R: 2.6, wallTop: 1.9, zBack: 2.6, zFront: -7.0,
          win: { y: 1.0, hw: 0.17, hh: 0.24, r: 0.15, pitch: 0.95, offset: 0.2 },
          aisles: [0], night: true, seed: 8,
        },
        cam: { x: 0, eye: 1.5, z0: 1.9, z1: -2.2, pitch: 0.1 },
        hotspots: [
          { id: "dome", at: [0.3, 3.05, -2.0], title: "Glass star dome", body: "Twelve panes of low-iron glass between brushed-brass ribs. The cabin dims so the sky can be brighter." },
          { id: "chaise", at: [-1.55, 0.75, -1.3], title: "Cognac chaise longue", body: "Made for lying back and finding Orion. A cashmere throw is folded at its foot." },
          { id: "sofa", at: [1.85, 0.85, -2.4], title: "Low sofa for two", body: "Deep plum velvet at the height of the windows, for watching the last light go." },
          { id: "bed", at: [0, 0.95, -5.6], title: "Bed alcove", body: "A double bed under the curve of the dome, linen by Frette, a walnut headboard with reading lights." },
        ],
      };
  }
}

/* ------------------------------ kits ------------------------------- */

const ECO_SEAT: Kit = {
  pivot: [0.5, 0.2],
  parts: [
    { size: [0.05, 0.34, 0.32], r: 0.012, at: [0, 0.17, 0.04], mat: "dark" },
    { size: [0.44, 0.1, 0.46], r: 0.03, at: [0, 0.37, 0], mat: "shell" },
    { size: [0.44, 0.12, 0.48], r: 0.05, at: [0, 0.47, -0.02], mat: "fabric" },
    { size: [0.44, 0.66, 0.11], r: 0.05, at: [0, 0.86, 0.22], mat: "fabric", back: true },
    { size: [0.45, 0.62, 0.035], r: 0.015, at: [0, 0.82, 0.29], mat: "shell", back: true },
    { size: [0.4, 0.2, 0.12], r: 0.05, at: [0, 1.19, 0.215], mat: "leather", back: true },
    { size: [0.27, 0.165, 0.012], r: 0.006, at: [0, 0.95, 0.31], mat: "screen", back: true },
    { size: [0.3, 0.05, 0.02], r: 0.006, at: [0, 0.74, 0.305], mat: "dark", back: true },
  ],
};
const ECO_ARM: Kit = {
  parts: [
    { size: [0.05, 0.055, 0.42], r: 0.02, at: [0, 0.66, 0.02], mat: "shell" },
    { size: [0.035, 0.22, 0.06], r: 0.01, at: [0, 0.53, 0.16], mat: "dark" },
  ],
};

const PRE_SEAT: Kit = {
  pivot: [0.52, 0.24],
  parts: [
    { size: [0.42, 0.3, 0.4], r: 0.02, at: [0, 0.15, 0.04], mat: "dark" },
    { size: [0.52, 0.12, 0.52], r: 0.04, at: [0, 0.37, 0], mat: "shell" },
    { size: [0.5, 0.13, 0.54], r: 0.06, at: [0, 0.48, -0.03], mat: "fabricPlain" },
    { size: [0.46, 0.06, 0.3], r: 0.025, at: [0, 0.34, -0.38], rot: [-1.0, 0, 0], mat: "fabricPlain" },
    { size: [0.5, 0.78, 0.13], r: 0.06, at: [0, 0.94, 0.24], mat: "fabricPlain", back: true },
    { size: [0.58, 0.96, 0.05], r: 0.025, at: [0, 0.92, 0.33], mat: "shell", back: true },
    { size: [0.045, 0.7, 0.24], r: 0.02, at: [0.285, 0.98, 0.22], mat: "shell", back: true },
    { size: [0.045, 0.7, 0.24], r: 0.02, at: [-0.285, 0.98, 0.22], mat: "shell", back: true },
    { size: [0.42, 0.22, 0.12], r: 0.05, at: [0, 1.3, 0.22], mat: "leather", back: true },
    { size: [0.34, 0.21, 0.012], r: 0.006, at: [0, 1.04, 0.36], mat: "screen", back: true },
    { size: [0.4, 0.012, 0.012], at: [0, 1.4, 0.36], mat: "brass", back: true },
  ],
};
const PRE_ARM: Kit = {
  parts: [
    { size: [0.09, 0.3, 0.5], r: 0.025, at: [0, 0.5, 0.02], mat: "shell" },
    { size: [0.11, 0.03, 0.52], r: 0.012, at: [0, 0.665, 0.02], mat: "walnut" },
  ],
};
const PRE_TABLE: Kit = {
  parts: [
    { size: [0.15, 0.62, 0.5], r: 0.02, at: [0, 0.31, 0.02], mat: "shell" },
    { size: [0.17, 0.035, 0.54], r: 0.012, at: [0, 0.64, 0.02], mat: "walnut" },
    { size: [0.17, 0.01, 0.01], at: [0, 0.625, -0.25], mat: "brass" },
  ],
};
const LAMP: Kit = {
  parts: [
    { size: [0.05, 0.015, 0.05], at: [0, 0.665, 0.18], mat: "brass", shape: "cyl" },
    { size: [0.014, 0.32, 0.014], at: [0, 0.82, 0.18], mat: "brass", shape: "cyl" },
    { size: [0.07, 0.05, 0.07], at: [0, 0.99, 0.15], rot: [0.5, 0, 0], mat: "brass", shape: "cyl" },
    { size: [0.05, 0.03, 0.05], at: [0, 0.965, 0.14], mat: "lampGlow", shape: "sphere" },
  ],
};

function suiteKit(divider: boolean): Kit {
  const parts: Kit["parts"] = [
    // aisle-side wall: fixed panels front and rear of the door opening
    { size: [0.05, 1.45, 0.9], r: 0.015, at: [0.49, 0.725, -0.55], mat: "walnut" },
    { size: [0.05, 1.45, 0.35], r: 0.015, at: [0.49, 0.725, 0.825], mat: "walnut" },
    { size: [0.06, 0.016, 2.02], r: 0.006, at: [0.49, 1.458, 0], mat: "brass" },
    // rear wall (faces the guest behind)
    { size: [1.02, 1.45, 0.05], r: 0.015, at: [0, 0.725, 0.99], mat: "walnut" },
    { size: [0.86, 1.05, 0.02], r: 0.01, at: [0, 0.78, 0.955], mat: "ivoryLeather" },
    { size: [1.02, 0.016, 0.07], r: 0.006, at: [0, 1.458, 0.99], mat: "brass" },
    // front wall with monitor
    { size: [0.96, 1.1, 0.05], r: 0.015, at: [0, 0.55, -0.99], mat: "walnut" },
    { size: [0.56, 0.33, 0.015], r: 0.006, at: [-0.04, 0.82, -0.955], mat: "screen" },
    // bed: walnut plinth, seat, ottoman
    { size: [0.62, 0.3, 1.85], r: 0.02, at: [-0.1, 0.15, -0.04], mat: "walnut" },
    { size: [0.6, 0.13, 0.62], r: 0.05, at: [-0.1, 0.37, 0.5], mat: "ivoryLeather" },
    { size: [0.6, 0.86, 0.15], r: 0.06, at: [-0.1, 0.8, 0.86], rot: [0.16, 0, 0], mat: "ivoryLeather" },
    { size: [0.42, 0.18, 0.1], r: 0.045, at: [-0.1, 1.15, 0.86], rot: [0.16, 0, 0], mat: "leather" },
    { size: [0.6, 0.11, 0.6], r: 0.04, at: [-0.1, 0.36, -0.62], mat: "ivoryLeather" },
    { size: [0.5, 0.04, 0.28], r: 0.015, at: [-0.1, 0.44, -0.66], mat: "linen" },
    // console + lamp
    { size: [0.24, 0.66, 0.82], r: 0.02, at: [0.33, 0.33, 0.35], mat: "walnut" },
    { size: [0.25, 0.012, 0.83], r: 0.004, at: [0.33, 0.665, 0.35], mat: "brass" },
    { size: [0.06, 0.02, 0.06], at: [0.36, 0.68, 0.62], mat: "brass", shape: "cyl" },
    { size: [0.018, 0.3, 0.018], at: [0.36, 0.83, 0.62], mat: "brass", shape: "cyl" },
    { size: [0.17, 0.12, 0.17], at: [0.36, 1.02, 0.62], mat: "shade", shape: "cyl" },
    { size: [0.02, 0.02, 0.02], at: [0.36, 1.08, 0.62], mat: "brass", shape: "cyl" },
  ];
  if (divider) {
    parts.push(
      { size: [0.04, 1.3, 2.0], r: 0.015, at: [-0.48, 0.65, 0], mat: "ivoryLeather" },
      { size: [0.05, 0.016, 2.0], r: 0.006, at: [-0.48, 1.305, 0], mat: "brass" }
    );
  } else {
    // window ledge in walnut
    parts.push({ size: [0.14, 0.05, 1.8], r: 0.015, at: [-0.48, 0.66, 0], mat: "walnut" });
  }
  return { parts };
}
const SUITE_WIN = suiteKit(false);
const SUITE_MID = suiteKit(true);
const DOOR: Kit = {
  parts: [
    { size: [0.035, 1.32, 0.76], r: 0.012, at: [0, 0.68, 0], mat: "walnut" },
    { size: [0.04, 0.9, 0.56], r: 0.01, at: [0, 0.78, 0], mat: "ivoryLeather" },
    { size: [0.05, 0.24, 0.02], r: 0.006, at: [0, 0.85, -0.32], mat: "brass" },
  ],
};

/* ---------------------------- interiors ---------------------------- */

export function Interior({
  id,
  def,
  mats,
  mobile,
  lite = false,
  doorClosed,
}: {
  id: CabinId;
  def: CabinDef;
  mats: CabinMaterials;
  mobile: boolean;
  /** Integrated GPU: keep the two bin downwashes and the port glow only. */
  lite?: boolean;
  doorClosed: boolean;
}) {
  return (
    <group>
      <Shell spec={def.spec} mats={mats} />
      {id === "economy" && <Economy def={def} mats={mats} />}
      {id === "premium" && <Premium def={def} mats={mats} />}
      {id === "first" && <First def={def} mats={mats} doorClosed={doorClosed} />}
      {id === "observatory" && <Observatory mats={mats} />}
      {id !== "observatory" ? <CabinLights def={def} mobile={mobile} lite={lite} /> : null}
    </group>
  );
}

function CabinLights({ def, mobile, lite }: { def: CabinDef; mobile: boolean; lite: boolean }) {
  const { zBack, zFront, bins, ceilingY = 2.5, R } = def.spec;
  if (lite) {
    // Integrated GPUs: area lights cost an LTC evaluation per pixel each.
    // Directional stand-ins give the same warm downwash and window glow;
    // the emissive LED coves and path lights still carry the detail.
    return (
      <group>
        <directionalLight position={[0.6, 5, 0.4]} color="#ffb36a" intensity={1.7} />
        <directionalLight position={[0, -2, 0.2]} color="#ffc48a" intensity={0.35} />
        <directionalLight position={[-5, 1.3, 0.3]} color="#ff8f5e" intensity={0.9} />
        <directionalLight position={[5, 1.3, -0.3]} color="#8e78c0" intensity={0.45} />
      </group>
    );
  }
  const L = zBack - zFront;
  const zc = (zBack + zFront) / 2;
  const by = (bins?.y0 ?? 1.8) - 0.02;
  const bx = (bins?.x0 ?? 1.6) + 0.35;
  return (
    <group>
      {/* downwash beneath the bins */}
      <rectAreaLight position={[bx, by, zc]} rotation-x={-Math.PI / 2} width={0.35} height={L} color="#ffb36a" intensity={mobile ? 5 : 4} />
      <rectAreaLight position={[-bx, by, zc]} rotation-x={-Math.PI / 2} width={0.35} height={L} color="#ffb36a" intensity={mobile ? 5 : 4} />
      {/* ceiling wash from the coves */}
      {!mobile && <rectAreaLight position={[0, ceilingY - 0.25, zc]} rotation-x={Math.PI / 2} width={2.6} height={L} color="#ffc48a" intensity={2.2} />}
      {/* dusk spilling in through the windows: ember on the port side, violet to starboard */}
      <rectAreaLight position={[-R + 0.15, 1.25, zc]} rotation-y={-Math.PI / 2} width={L} height={0.6} color="#ff8f5e" intensity={mobile ? 3 : 2.4} />
      {!mobile && <rectAreaLight position={[R - 0.15, 1.25, zc]} rotation-y={Math.PI / 2} width={L} height={0.6} color="#8e78c0" intensity={1.4} />}
    </group>
  );
}

function Economy({ def, mats }: { def: CabinDef; mats: CabinMaterials }) {
  const { seats, arms } = useMemo(() => {
    const r = mulberry(21);
    const rows = Math.floor((def.spec.zBack - def.spec.zFront - 2.9) / ECO.pitch) + 1;
    const seats: Placement[] = [];
    const arms: Placement[] = [];
    const blocks = [ECO.xs.slice(0, 3), ECO.xs.slice(3, 6), ECO.xs.slice(6)];
    for (let i = 0; i < rows; i++) {
      const z = ecoZ(i);
      for (const x of ECO.xs) seats.push({ x, z, tilt: 0.12 + (r() < 0.2 ? 0.1 : 0) });
      for (const b of blocks) {
        arms.push({ x: b[0] - 0.235, z });
        for (const x of b) arms.push({ x: x + 0.235, z });
      }
    }
    return { seats, arms };
  }, [def]);
  return (
    <group>
      <KitInstances kit={ECO_SEAT} placements={seats} mats={mats} />
      <KitInstances kit={ECO_ARM} placements={arms} mats={mats} />
    </group>
  );
}

function Premium({ def, mats }: { def: CabinDef; mats: CabinMaterials }) {
  const { seats, arms, tables, lamps } = useMemo(() => {
    const r = mulberry(33);
    const rows = Math.floor((def.spec.zBack - def.spec.zFront - 2.9) / PRE.pitch) + 1;
    const seats: Placement[] = [];
    const arms: Placement[] = [];
    const tables: Placement[] = [];
    const lamps: Placement[] = [];
    for (let i = 0; i < rows; i++) {
      const z = preZ(i);
      for (const x of PRE.xs) seats.push({ x, z, tilt: 0.14 + (r() < 0.25 ? 0.14 : 0) });
      for (const x of [-0.9, -0.3, 0.3, 0.9, -1.33, 1.33]) arms.push({ x, z });
      for (const x of [-2.02, 2.02]) {
        tables.push({ x, z });
        lamps.push({ x, z });
      }
    }
    return { seats, arms, tables, lamps };
  }, [def]);
  return (
    <group>
      <KitInstances kit={PRE_SEAT} placements={seats} mats={mats} />
      <KitInstances kit={PRE_ARM} placements={arms} mats={mats} />
      <KitInstances kit={PRE_TABLE} placements={tables} mats={mats} />
      <KitInstances kit={LAMP} placements={lamps} mats={mats} />
      <pointLight position={[-2.02, 1.05, preZ(0) + 0.1]} color="#ffb877" intensity={0.9} distance={2.4} decay={2} />
      <pointLight position={[-2.02, 1.05, preZ(2) + 0.1]} color="#ffb877" intensity={0.7} distance={2.2} decay={2} />
    </group>
  );
}

function First({ def, mats, doorClosed }: { def: CabinDef; mats: CabinMaterials; doorClosed: boolean }) {
  const { win, mid, doors } = useMemo(() => {
    const rows = Math.floor((def.spec.zBack - def.spec.zFront - 3.2) / FST.pitch) + 1;
    const win: Placement[] = [];
    const mid: Placement[] = [];
    const doors: Placement[] = [];
    const r = mulberry(55);
    for (let i = 0; i < rows; i++) {
      const z = fstZ(i);
      win.push({ x: -2.1, z }, { x: 2.1, z, mirror: true });
      mid.push({ x: -0.5, z, mirror: true }, { x: 0.5, z });
      // door positions: x of the door track, open = slid forward
      const tracks: [number, boolean][] = [
        [-2.1 + 0.53, false],
        [2.1 - 0.53, true],
        [-0.5 - 0.53, true],
        [0.5 + 0.53, false],
      ];
      tracks.forEach(([x], k) => {
        if (i === 1 && k === 0) return; // the hero door is animated separately
        const closed = r() < 0.3;
        doors.push({ x, z: z + (closed ? 0.27 : -0.5) });
      });
    }
    return { win, mid, doors };
  }, [def]);
  return (
    <group>
      <KitInstances kit={SUITE_WIN} placements={win} mats={mats} />
      <KitInstances kit={SUITE_MID} placements={mid} mats={mats} />
      <KitInstances kit={DOOR} placements={doors} mats={mats} />
      <HeroDoor x={-2.1 + 0.53} z={fstZ(1)} closed={doorClosed} mats={mats} />
      <pointLight position={[-1.74, 1.05, fstZ(0) + 0.62]} color="#ffb877" intensity={1.1} distance={2.6} decay={2} />
      <pointLight position={[-1.74, 1.05, fstZ(1) + 0.62]} color="#ffb877" intensity={1.1} distance={2.6} decay={2} />
      <pointLight position={[0.86, 1.05, fstZ(0) + 0.62]} color="#ffb877" intensity={0.8} distance={2.4} decay={2} />
    </group>
  );
}

function HeroDoor({ x, z, closed, mats }: { x: number; z: number; closed: boolean; mats: CabinMaterials }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    g.position.z = THREE.MathUtils.damp(g.position.z, z + (closed ? 0.27 : -0.5), 3.2, dt);
  });
  return (
    <group ref={ref} position={[x, 0, z - 0.5]}>
      <RBox size={[0.035, 1.32, 0.76]} r={0.012} mat="walnut" mats={mats} position={[0, 0.68, 0]} />
      <RBox size={[0.04, 0.9, 0.56]} r={0.01} mat="ivoryLeather" mats={mats} position={[0, 0.78, 0]} />
      <RBox size={[0.05, 0.24, 0.02]} r={0.006} mat="brass" mats={mats} position={[0, 0.85, -0.32]} />
    </group>
  );
}

/* --------------------------- observatory --------------------------- */

const DOME = { a: 2.4, b: 1.65, c: 4.8, y: 1.9, z: -2.2 };

function Observatory({ mats }: { mats: CabinMaterials }) {
  const ribs = useMemo(() => {
    const { a, b, c, y, z } = DOME;
    const arc = (f: (t: number) => THREE.Vector3, n = 40) => Array.from({ length: n + 1 }, (_, i) => f((i / n) * Math.PI));
    const out: THREE.Vector3[][] = [];
    for (let k = -4; k <= 4; k++) {
      const dz = (k / 5) * c;
      const s = Math.sqrt(1 - (dz / c) ** 2);
      out.push(arc((t) => new THREE.Vector3(a * s * Math.cos(t), y + b * s * Math.sin(t), z + dz)));
    }
    for (const fx of [0, -0.55, 0.55]) {
      const s = Math.sqrt(1 - fx * fx);
      out.push(arc((t) => new THREE.Vector3(fx * a, y + b * s * Math.sin(t), z + c * s * Math.cos(t))));
    }
    out.push(arc((t) => new THREE.Vector3(a * Math.cos(t), y, z + c * Math.sin(t)), 60));
    out.push(arc((t) => new THREE.Vector3(a * Math.cos(t), y, z - c * Math.sin(t)), 60));
    return out;
  }, []);

  return (
    <group>
      <StarSphere />
      {/* glass dome */}
      <mesh position={[0, DOME.y, DOME.z]} scale={[DOME.a, DOME.b, DOME.c]} material={mats.glass}>
        <sphereGeometry args={[1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      {ribs.map((p, i) => (
        <Rib key={i} points={p} radius={i >= ribs.length - 2 ? 0.03 : 0.016} mats={mats} />
      ))}

      {/* rug */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.006, -1.6]}>
        <planeGeometry args={[3.3, 4.4]} />
        <meshStandardMaterial color="#c8a678" roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.008, -1.6]}>
        <planeGeometry args={[3.1, 4.2]} />
        <meshStandardMaterial color="#2a2244" roughness={1} />
      </mesh>

      {/* chaise longue, port side, head toward the nose */}
      <group position={[-1.55, 0, -1.3]}>
        <RBox size={[0.7, 0.22, 1.75]} r={0.03} mat="walnut" mats={mats} position={[0, 0.17, 0]} />
        <RBox size={[0.66, 0.14, 1.4]} r={0.06} mat="leather" mats={mats} position={[0, 0.34, 0.15]} />
        <RBox size={[0.66, 0.14, 0.6]} r={0.06} mat="leather" mats={mats} position={[0, 0.5, -0.66]} rotation-x={0.55} />
        <mesh position={[0, 0.5, 0.82]} rotation-z={Math.PI / 2} material={mats.leather}>
          <cylinderGeometry args={[0.08, 0.08, 0.62, 20]} />
        </mesh>
        <RBox size={[0.5, 0.03, 0.4]} r={0.012} mat="linen" mats={mats} position={[0, 0.43, 0.45]} />
        {[-0.3, 0.3].flatMap((x) => [-0.8, 0.8].map((z) => (
          <mesh key={`${x}${z}`} position={[x, 0.03, z]} material={mats.brass}>
            <cylinderGeometry args={[0.02, 0.015, 0.06, 10]} />
          </mesh>
        )))}
      </group>
      {/* side table + lamp by the chaise */}
      <group position={[-1.75, 0, -2.6]}>
        <mesh position={[0, 0.25, 0]} material={mats.brass}>
          <cylinderGeometry args={[0.02, 0.03, 0.5, 12]} />
        </mesh>
        <mesh position={[0, 0.51, 0]} material={mats.walnut}>
          <cylinderGeometry args={[0.24, 0.24, 0.035, 36]} />
        </mesh>
        <mesh position={[0, 0.7, 0]} material={mats.brass}>
          <cylinderGeometry args={[0.012, 0.012, 0.36, 10]} />
        </mesh>
        <mesh position={[0, 0.92, 0]} material={mats.shade}>
          <cylinderGeometry args={[0.09, 0.13, 0.16, 28, 1, true]} />
        </mesh>
        <pointLight position={[0, 0.88, 0]} color="#ffb06a" intensity={1.6} distance={3.2} decay={2} />
      </group>

      {/* low sofa, starboard, facing the centre */}
      <group position={[1.85, 0, -2.4]}>
        <RBox size={[0.82, 0.22, 2.1]} r={0.04} mat="walnut" mats={mats} position={[0, 0.13, 0]} />
        <RBox size={[0.7, 0.16, 0.98]} r={0.07} mat="velvet" mats={mats} position={[-0.05, 0.32, -0.5]} />
        <RBox size={[0.7, 0.16, 0.98]} r={0.07} mat="velvet" mats={mats} position={[-0.05, 0.32, 0.5]} />
        <RBox size={[0.2, 0.42, 2.0]} r={0.08} mat="velvet" mats={mats} position={[0.32, 0.5, 0]} rotation-z={-0.12} />
        <RBox size={[0.8, 0.34, 0.16]} r={0.06} mat="velvet" mats={mats} position={[0, 0.38, -1.05]} />
        <RBox size={[0.8, 0.34, 0.16]} r={0.06} mat="velvet" mats={mats} position={[0, 0.38, 1.05]} />
        <RBox size={[0.14, 0.32, 0.36]} r={0.07} mat="leather" mats={mats} position={[0.15, 0.55, -0.55]} rotation-z={-0.2} />
        <RBox size={[0.14, 0.3, 0.34]} r={0.07} mat="linen" mats={mats} position={[0.15, 0.55, 0.45]} rotation-z={-0.25} />
      </group>
      {/* coffee table */}
      <group position={[0.55, 0, -2.3]}>
        <mesh position={[0, 0.18, 0]} material={mats.brass}>
          <cylinderGeometry args={[0.05, 0.12, 0.34, 20]} />
        </mesh>
        <mesh position={[0, 0.36, 0]} material={mats.walnut}>
          <cylinderGeometry args={[0.42, 0.42, 0.04, 48]} />
        </mesh>
        <mesh position={[0.1, 0.43, 0.05]} material={mats.glass}>
          <cylinderGeometry args={[0.035, 0.025, 0.1, 16]} />
        </mesh>
      </group>

      {/* bed alcove at the nose */}
      <group position={[0, 0, -5.9]}>
        <RBox size={[0.2, 1.95, 0.26]} r={0.03} mat="walnut" mats={mats} position={[-1.5, 0.975, 1.15]} />
        <RBox size={[0.2, 1.95, 0.26]} r={0.03} mat="walnut" mats={mats} position={[1.5, 0.975, 1.15]} />
        <RBox size={[3.2, 0.2, 0.26]} r={0.03} mat="walnut" mats={mats} position={[0, 1.92, 1.15]} />
        <RBox size={[3.0, 0.02, 0.03]} mat="brass" mats={mats} position={[0, 1.81, 1.29]} />
        <RBox size={[2.6, 1.3, 0.12]} r={0.03} mat="walnut" mats={mats} position={[0, 0.65, -1.0]} />
        <RBox size={[2.2, 0.9, 0.05]} r={0.04} mat="ivoryLeather" mats={mats} position={[0, 0.8, -0.93]} />
        <RBox size={[2.3, 0.34, 1.9]} r={0.03} mat="walnut" mats={mats} position={[0, 0.17, 0]} />
        <RBox size={[2.2, 0.22, 1.82]} r={0.08} mat="linen" mats={mats} position={[0, 0.45, 0]} />
        <RBox size={[2.24, 0.06, 1.15]} r={0.03} mat="velvet" mats={mats} position={[0, 0.58, 0.32]} />
        <RBox size={[0.7, 0.16, 0.36]} r={0.08} mat="linen" mats={mats} position={[-0.5, 0.64, -0.68]} rotation-x={-0.3} />
        <RBox size={[0.7, 0.16, 0.36]} r={0.08} mat="linen" mats={mats} position={[0.5, 0.64, -0.68]} rotation-x={-0.3} />
        {[-1.0, 1.0].map((x) => (
          <group key={x} position={[x, 1.1, -0.88]}>
            <mesh material={mats.brass} rotation-x={Math.PI / 2}>
              <cylinderGeometry args={[0.05, 0.05, 0.08, 20]} />
            </mesh>
            <mesh position={[0, 0, 0.042]} material={mats.lampGlow}>
              <circleGeometry args={[0.035, 20]} />
            </mesh>
          </group>
        ))}
        <pointLight position={[0, 1.2, -0.4]} color="#ffb877" intensity={1.8} distance={3.5} decay={2} />
      </group>

      {/* low practicals + moonlight through the dome */}
      <hemisphereLight args={["#7d86c8", "#2a1f2e", 0.35]} />
      <directionalLight position={[2, 8, -3]} color="#a9b6ff" intensity={0.4} />
      <rectAreaLight position={[-2.35, 0.95, -1.5]} rotation-y={-Math.PI / 2} width={8} height={0.6} color="#8e78c0" intensity={1.4} />
      <rectAreaLight position={[2.35, 0.95, -1.5]} rotation-y={Math.PI / 2} width={8} height={0.6} color="#8e78c0" intensity={1.4} />
      <pointLight position={[0, 1.6, 0.8]} color="#ffb06a" intensity={1.2} distance={4} decay={2} />
    </group>
  );
}
