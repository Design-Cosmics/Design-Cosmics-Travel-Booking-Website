"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { gpuTier, useAdaptiveDpr } from "@/lib/quality";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";
import type { CabinId } from "@/lib/api";
import { createCabinMaterials } from "./cabin/materials";
import { cabinDef, Interior, type CabinDef, type HotspotDef } from "./cabin/interiors";

if (typeof window !== "undefined") RectAreaLightUniformsLib.init();

/**
 * First-person walk down a Duskline cabin. The parent owns the inputs as
 * refs (so scrolling and pointer movement never re-render React):
 *   progress  0 → 1 along the aisle (scroll)
 *   nudge     extra dolly from drag / arrow buttons
 *   look      pointer position, −1 → 1 on both axes
 */
export type CabinSceneProps = {
  cabin: CabinId;
  progress: RefObject<number>;
  nudge: RefObject<number>;
  look: RefObject<{ x: number; y: number }>;
  active: boolean;
  mobile: boolean;
  reduced: boolean;
};

export default function CabinScene(props: CabinSceneProps) {
  const { active, mobile, cabin } = props;
  const def = useMemo(() => cabinDef(cabin, mobile), [cabin, mobile]);
  const [doorClosed, setDoorClosed] = useState(false);
  // Hotspots are plain DOM over the canvas, positioned each frame by
  // <HotspotTracker>. (drei's <Html> creates a React root per label, and
  // tearing those down mid-render crashed the scene when switching cabins.)
  const slots = useRef<(HTMLDivElement | null)[]>([]);
  const { dpr, monitor } = useAdaptiveDpr(true);
  return (
    <div className="relative h-full w-full">
      <Canvas
        frameloop={active ? "always" : "never"}
        dpr={dpr}
        gl={{ antialias: !mobile, powerPreference: "high-performance" }}
        camera={{ fov: mobile ? 72 : 58, near: 0.05, far: 120, position: [-1, 1.6, 1.4] }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.15;
        }}
      >
        {monitor}
        <color attach="background" args={["#0b0a12"]} />
        <SceneBody {...props} def={def} doorClosed={doorClosed} />
        <HotspotTracker items={def.hotspots} slots={slots} />
      </Canvas>
      <Hotspots key={cabin} items={def.hotspots} slots={slots} doorClosed={doorClosed} onDoor={() => setDoorClosed((v) => !v)} />
    </div>
  );
}

function SceneBody({
  cabin,
  progress,
  nudge,
  look,
  mobile,
  reduced,
  def,
  doorClosed,
}: CabinSceneProps & { def: CabinDef; doorClosed: boolean }) {
  const [lite] = useState(() => gpuTier() === "low");
  const mats = useMemo(() => createCabinMaterials(lite), [lite]);
  useEffect(() => () => mats.dispose(), [mats]);
  const isObs = cabin === "observatory";

  return (
    <>
      <fog attach="fog" args={[isObs ? "#0c0b18" : "#1a1119", isObs ? 7 : 7, isObs ? 22 : 19]} />
      <hemisphereLight args={["#ffe1c2", "#1a1730", isObs ? 0.15 : 0.35]} />
      <ambientLight intensity={0.06} color="#ffd2a8" />
      <Environment resolution={mobile ? 64 : 128} frames={1} environmentIntensity={isObs ? 0.35 : 0.55}>
        <Lightformer form="rect" intensity={3} color="#ffbf85" position={[0, 4, 0]} rotation-x={Math.PI / 2} scale={[3, 20, 1]} />
        <Lightformer form="rect" intensity={2.4} color="#ff9161" position={[-5, 1.2, 0]} rotation-y={Math.PI / 2} scale={[20, 0.8, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#8d79c2" position={[5, 1.2, 0]} rotation-y={-Math.PI / 2} scale={[20, 0.8, 1]} />
        <Lightformer form="rect" intensity={0.8} color="#f4efe8" position={[0, 1.5, -8]} scale={[4, 2, 1]} />
      </Environment>

      <Interior key={cabin} id={cabin} def={def} mats={mats} mobile={mobile} lite={lite} doorClosed={doorClosed} />
      <Rig def={def} cabin={cabin} progress={progress} nudge={nudge} look={look} reduced={reduced} />
    </>
  );
}

const ease = (t: number) => t * t * (3 - 2 * t);

function Rig({
  def,
  cabin,
  progress,
  nudge,
  look,
  reduced,
}: {
  def: CabinDef;
  cabin: CabinId;
  progress: RefObject<number>;
  nudge: RefObject<number>;
  look: RefObject<{ x: number; y: number }>;
  reduced: boolean;
}) {
  const cur = useRef({ z: def.cam.z0, yaw: 0, pitch: def.cam.pitch, intro: 1, snap: true, t: 0 });
  useEffect(() => {
    cur.current.intro = reduced ? 0 : 1;
    cur.current.snap = true;
  }, [cabin, reduced]);

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const c = cur.current;
    const cam = state.camera;
    const p = THREE.MathUtils.clamp((progress.current ?? 0) + (nudge.current ?? 0), 0, 1);
    const tz = THREE.MathUtils.lerp(def.cam.z0, def.cam.z1, ease(p));
    if (c.snap) {
      c.z = tz;
      c.snap = false;
    }
    c.z = THREE.MathUtils.damp(c.z, tz, reduced ? 20 : 3.2, dt);
    c.intro = THREE.MathUtils.damp(c.intro, 0, 1.8, dt);
    c.t += dt;
    const l = look.current ?? { x: 0, y: 0 };
    const maxYaw = 0.42;
    c.yaw = THREE.MathUtils.damp(c.yaw, reduced ? 0 : -l.x * maxYaw, 2.4, dt);
    c.pitch = THREE.MathUtils.damp(c.pitch, def.cam.pitch + (reduced ? 0 : -l.y * 0.14), 2.4, dt);
    const sway = reduced ? 0 : Math.sin(c.t * 0.35) * 0.008;
    cam.position.set(def.cam.x + sway, def.cam.eye + c.intro * 0.22 + Math.sin(c.t * 0.5) * 0.004, c.z + c.intro * 2.0);
    cam.rotation.set(c.pitch - c.intro * 0.06, c.yaw + c.intro * 0.05, 0, "YXZ");
  });
  return null;
}

/* ----------------------------- hotspots ----------------------------- */

type Slots = RefObject<(HTMLDivElement | null)[]>;

const _v = new THREE.Vector3();

/** Projects each hotspot to screen space and fades it by distance. */
function HotspotTracker({ items, slots }: { items: HotspotDef[]; slots: Slots }) {
  useFrame((state) => {
    const { width, height } = state.size;
    items.forEach((h, i) => {
      const el = slots.current[i];
      if (!el) return;
      _v.set(...h.at);
      const d = _v.distanceTo(state.camera.position);
      _v.project(state.camera);
      const behind = _v.z > 1;
      const o = behind ? 0 : THREE.MathUtils.clamp((7.5 - d) / 2.5, 0, 1) * THREE.MathUtils.clamp((d - 0.7) / 0.6, 0, 1);
      const x = (_v.x * 0.5 + 0.5) * width;
      const y = (-_v.y * 0.5 + 0.5) * height;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      el.style.opacity = o.toFixed(3);
      el.style.pointerEvents = o > 0.2 ? "auto" : "none";
    });
  });
  return null;
}

function Hotspots({ items, slots, doorClosed, onDoor }: { items: HotspotDef[]; slots: Slots; doorClosed: boolean; onDoor: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {items.map((h, i) => (
        <div
          key={h.id}
          ref={(el) => {
            slots.current[i] = el;
          }}
          className="absolute left-0 top-0 z-[11]"
          style={{ opacity: 0, pointerEvents: "none" }}
        >
          <Hotspot
            h={h}
            index={i}
            open={open === h.id}
            onToggle={() => setOpen((o) => (o === h.id ? null : h.id))}
            action={h.door ? { label: doorClosed ? "Open the door" : "Close the door", run: onDoor } : undefined}
          />
        </div>
      ))}
    </div>
  );
}

function Hotspot({
  h,
  index,
  open,
  onToggle,
  action,
}: {
  h: HotspotDef;
  index: number;
  open: boolean;
  onToggle: () => void;
  action?: { label: string; run: () => void };
}) {
  return (
      <div className="relative">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-label={h.title}
          className="group relative grid h-8 w-8 place-items-center rounded-full"
        >
          <span className="absolute inset-0 animate-ping rounded-full border border-champagne/40 [animation-duration:2.6s]" />
          <span className="absolute inset-1 rounded-full border border-champagne/70 bg-ink/45 backdrop-blur-sm transition-colors duration-500 group-hover:border-ember group-hover:bg-ember/25" />
          <span className={`relative h-1.5 w-1.5 rounded-full transition-colors ${open ? "bg-ember" : "bg-champagne"}`} />
        </button>
        <div
          className={`absolute bottom-10 left-1/2 w-[236px] -translate-x-1/2 origin-bottom rounded-[3px] border border-champagne/20 bg-[linear-gradient(180deg,rgba(28,24,44,0.92),rgba(12,14,28,0.94))] p-4 text-left shadow-[0_30px_60px_-20px_rgba(0,0,0,0.8)] backdrop-blur-md transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            open ? "pointer-events-auto translate-y-0 scale-100 opacity-100" : "pointer-events-none translate-y-2 scale-95 opacity-0"
          }`}
          role="dialog"
          aria-hidden={!open}
        >
          <p className="font-mono text-[9px] uppercase tracking-[0.28em] text-champagne/75">Detail 0{index + 1}</p>
          <p className="mt-1.5 font-serif text-[22px] leading-[1.05] text-ivory">{h.title}</p>
          <p className="mt-2 text-[12.5px] leading-relaxed text-ivory/65">{h.body}</p>
          {action && (
            <button
              type="button"
              onClick={action.run}
              className="mt-3 font-mono text-[9.5px] uppercase tracking-[0.24em] text-ember underline-offset-4 hover:underline"
            >
              {action.label} →
            </button>
          )}
          <span className="absolute -bottom-[5px] left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-b border-r border-champagne/20 bg-[#0d0f1e]" />
        </div>
      </div>
  );
}
