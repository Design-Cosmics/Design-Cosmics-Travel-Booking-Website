"use client";

import * as THREE from "three";
import { gpuTier, useAdaptiveDpr } from "@/lib/quality";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { useRef, useState } from "react";
import { Airliner } from "./Airliner";
import { CloudSea, PlaneShadow, SkyDome } from "./Atmosphere";
import { CUTAWAY, journey, PHASE, smoothstep } from "@/lib/journey";
import { getCabin } from "@/mock/cabins";

type Pose = { pos: THREE.Vector3; target: THREE.Vector3; up: THREE.Vector3 };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP_Y = V(0, 1, 0);

const FOV = 32;
const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));

function poses(aspect: number) {
  const portrait = aspect < 0.85;
  const overheadUp = portrait ? V(1, 0, 0) : V(0, 0, -1);
  // Height at which the fuselage occupies ~60% of the frame's long side.
  const overheadH = portrait ? 15.5 / (2 * TAN) : 21 / (2 * TAN * aspect);
  const hero: Pose = portrait
    ? { pos: V(15, 4, 40), target: V(1.6, -7.4, 0), up: UP_Y }
    : { pos: V(14.5, 3.2, 12.5), target: V(-2.6 + Math.max(0, 1.75 - aspect) * 2.6, -0.9, 1.6), up: UP_Y };
  const showcase: Pose = portrait
    ? { pos: V(14, 18, 16), target: V(0, -1, 0), up: UP_Y }
    : { pos: V(10.5, 11.5, 11.5), target: V(0.4, -0.6, 0), up: UP_Y };
  const overhead: Pose = { pos: V(0, overheadH, 0.001), target: V(0, 0, 0), up: overheadUp };
  return { hero, showcase, overhead, portrait, overheadUp };
}

function cabinCenterX(id: Parameters<typeof getCabin>[0]) {
  const [a, b] = getCabin(id).span;
  const s = (a + b) / 2;
  return { x: CUTAWAY.x0 + s * (CUTAWAY.x1 - CUTAWAY.x0), len: (b - a) * (CUTAWAY.x1 - CUTAWAY.x0) };
}

function lerpPose(a: Pose, b: Pose, t: number, out: Pose) {
  out.pos.lerpVectors(a.pos, b.pos, t);
  out.target.lerpVectors(a.target, b.target, t);
  out.up.lerpVectors(a.up, b.up, t).normalize();
}

const tmp = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3() };

// Scratch poses reused every frame (single rig per page).
const pose: Pose = { pos: V(0, 0, 0), target: V(0, 0, 0), up: V(0, 1, 0) };
const seatPose: Pose = { pos: V(0, 0, 0), target: V(0, 0, 0), up: V(0, 1, 0) };

let announced = false;

function CameraRig() {
  useFrame((state, dt) => {
    if (!announced && state.clock.elapsedTime > 0.3) {
      announced = true;
      window.dispatchEvent(new Event("duskline:ready"));
    }
    const { camera, size } = state;
    const aspect = size.width / size.height;
    const P = poses(aspect);
    const d = Math.min(dt, 0.05);
    journey.smooth = THREE.MathUtils.damp(journey.smooth, journey.progress, 5, d);
    journey.seatBlend = THREE.MathUtils.damp(journey.seatBlend, journey.seatMode ? 1 : 0, 3.2, d);
    const p = journey.smooth;

    // Scroll keyframes: hero → showcase → overhead.
    if (p < PHASE.heroEnd) {
      lerpPose(P.hero, P.hero, 0, pose);
    } else if (p < PHASE.showcase) {
      lerpPose(P.hero, P.showcase, smoothstep(PHASE.heroEnd, PHASE.showcase, p), pose);
    } else {
      lerpPose(P.showcase, P.overhead, smoothstep(PHASE.showcase, PHASE.overhead, p), pose);
    }

    // Zoom into the focused cabin.
    if (journey.seatBlend > 0.001) {
      const { x, len } = cabinCenterX(journey.focusCabin);
      const visible = Math.max(len / 0.82, 4.4);
      const h = P.portrait ? visible / (2 * TAN) : visible / (2 * TAN * aspect);
      seatPose.pos.set(x, h, 0.001);
      seatPose.target.set(x, 0, 0);
      seatPose.up.copy(P.overheadUp);
      const k = journey.seatBlend;
      pose.pos.lerp(seatPose.pos, k);
      pose.target.lerp(seatPose.target, k);
      pose.up.lerp(seatPose.up, k).normalize();
    }

    // Gentle pointer parallax, faded out once overhead.
    const free = 1 - smoothstep(PHASE.showcase, PHASE.overhead, p);
    pose.pos.x += journey.pointer.x * 0.6 * free;
    pose.pos.y += journey.pointer.y * 0.35 * free;
    // Slow drift so the hero never feels frozen.
    const t = state.clock.elapsedTime;
    pose.pos.z += Math.sin(t * 0.2) * 0.25 * free;

    camera.position.copy(pose.pos);
    camera.up.copy(pose.up);
    camera.lookAt(pose.target);
    camera.updateMatrixWorld();

    projectOverlay(camera, size.width, size.height);
  });
  return null;
}

function project(v: THREE.Vector3, camera: THREE.Camera, w: number, h: number, out: THREE.Vector3) {
  out.copy(v).project(camera);
  out.set(((out.x + 1) / 2) * w, ((1 - out.y) / 2) * h, out.z);
  return out;
}

const C0 = V(CUTAWAY.x0, CUTAWAY.y, -CUTAWAY.halfWidth);
const C1 = V(CUTAWAY.x1, CUTAWAY.y, -CUTAWAY.halfWidth);
const C2 = V(CUTAWAY.x0, CUTAWAY.y, CUTAWAY.halfWidth);

/** Pins the DOM cutaway to the fuselage roof with an affine CSS matrix. */
function projectOverlay(camera: THREE.Camera, w: number, h: number) {
  const el = journey.overlayEl;
  if (!el) return;
  const p0 = project(C0, camera, w, h, tmp.a);
  const p1 = project(C1, camera, w, h, tmp.b);
  const p2 = project(C2, camera, w, h, tmp.c);
  const ax = (p1.x - p0.x) / CUTAWAY.svgW;
  const ay = (p1.y - p0.y) / CUTAWAY.svgW;
  const bx = (p2.x - p0.x) / CUTAWAY.svgH;
  const by = (p2.y - p0.y) / CUTAWAY.svgH;
  el.style.transform = `matrix(${ax},${ay},${bx},${by},${p0.x},${p0.y})`;
  const o = smoothstep(PHASE.cutawayIn, PHASE.cutawayFull, journey.smooth) * (1 - journey.seatBlend);
  el.style.opacity = o.toFixed(3);
  el.style.pointerEvents = o > 0.6 ? "auto" : "none";
}

/**
 * Opening shot: the aircraft arrives from the far side of the sunset, banking
 * out of a long descending turn, and settles into the hero pose. Runs once,
 * only when the page opens at the top; skipped for reduced motion.
 */
function IntroFlyby({ children }: { children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null);
  const t0 = useRef(-1);
  const skip = useRef<boolean | null>(null);
  useFrame((state) => {
    const el = g.current;
    if (!el) return;
    if (skip.current === null) {
      skip.current =
        window.matchMedia("(prefers-reduced-motion: reduce)").matches || journey.progress > PHASE.heroEnd * 0.5;
    }
    if (skip.current) return;
    if (t0.current < 0) t0.current = state.clock.elapsedTime + 0.6; // let the preloader lift first
    const k = THREE.MathUtils.clamp((state.clock.elapsedTime - t0.current) / 4.2, 0, 1);
    const e = 1 - Math.pow(1 - k, 3);
    const r = 1 - e;
    el.position.set(-46 * r, 7 * r * r - 1.5 * Math.sin(r * Math.PI) , -34 * r);
    el.rotation.set(0.5 * Math.sin(r * Math.PI) * r, 0.55 * r, 0.12 * r);
    if (k >= 1) skip.current = true;
  });
  return <group ref={g}>{children}</group>;
}

export default function FlightScene({ active }: { active: boolean }) {
  const { dpr, monitor } = useAdaptiveDpr(true);
  const [lowGpu] = useState(() => gpuTier() === "low");
  return (
    <Canvas
      frameloop={active ? "always" : "never"}
      dpr={dpr}
      camera={{ fov: FOV, near: 0.1, far: 1200, position: [4, 2, 18] }}
      shadows="soft"
      gl={{ antialias: true, powerPreference: "high-performance", toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.08 }}
      onPointerMove={(e) => {
        journey.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
        journey.pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
      }}
    >
      {/* Adaptive quality: drop resolution on slow GPUs, restore when headroom returns. */}
      {monitor}
      <SkyDome />
      <CloudSea />
      <PlaneShadow />
      <hemisphereLight args={["#b7acd6", "#4a3350", 0.5]} />
      {/* Key: low dusk sun, raised a little so wings and crown catch it. */}
      <directionalLight
        castShadow
        position={[-15, 11, -8]}
        color="#ffb184"
        intensity={2.4}
        shadow-mapSize={lowGpu ? [1024, 1024] : [2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
        shadow-camera-near={1}
        shadow-camera-far={45}
      />
      {/* Cool sky fill on the camera side, warm kicker from below (cloud bounce). */}
      <directionalLight position={[8, 10, 12]} color="#c7bce6" intensity={0.55} />
      <directionalLight position={[4, -8, 6]} color="#e39a8a" intensity={0.35} />
      <Environment files="/hdri/dusk_1k.hdr" resolution={512} frames={1} environmentIntensity={0.9}>
        {/* Horizon glow wrapping the sun side, the main source of reflections. */}
        <Lightformer form="rect" intensity={4} color="#ff9663" position={[-20, 0.5, -12]} rotation-y={Math.PI / 3} scale={[50, 5, 1]} />
        <Lightformer form="rect" intensity={1.6} color="#e88a8a" position={[0, 0, -24]} scale={[60, 6, 1]} />
        <Lightformer form="rect" intensity={1.1} color="#b48fb0" position={[22, 1, 6]} rotation-y={-Math.PI / 2} scale={[50, 8, 1]} />
        {/* Indigo sky dome and pink cloud floor. */}
        <Lightformer form="rect" intensity={0.9} color="#7c78b4" position={[0, 18, 0]} rotation-x={Math.PI / 2} scale={[60, 60, 1]} />
        <Lightformer form="rect" intensity={1.0} color="#c58aa0" position={[0, -12, 0]} rotation-x={-Math.PI / 2} scale={[60, 60, 1]} />
        {/* Hot sun streak for crisp specular highlights along the fuselage. */}
        <Lightformer form="ring" intensity={12} color="#ffd2a6" position={[-18, 3, -10]} scale={3} />
        <Lightformer form="rect" intensity={3} color="#ffe2c4" position={[10, 6, 14]} scale={[10, 0.8, 1]} />
      </Environment>
      <IntroFlyby>
        <Airliner />
      </IntroFlyby>
      <CameraRig />
    </Canvas>
  );
}
