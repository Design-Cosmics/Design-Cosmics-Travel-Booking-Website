"use client";

import { Suspense, useMemo, useRef } from "react";
import * as THREE from "three";
import { useAdaptiveDpr } from "@/lib/quality";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { FilmSky } from "./film/Sky";
import { FilmGround, GROUND, Terminal } from "./film/Ground";
import { CloudFloor, CloudPuffs, CLOUDS } from "./film/Clouds";
import { LightField, LIGHTS, readPointLimit } from "./film/Lights";
import { PlaneRig, PLANE } from "./film/Plane";
import { cityLights, departureLights, destinationRunwayLights } from "./film/places";
import { U } from "./film/shaders";
import { createLook, sampleLook } from "./film/look";
import { CAM, GEAR_H, LIFT, altOf, clamp, film, monotone, smoothstep, speedOf, xOf } from "./film/timeline";

/**
 * THE JOURNEY — one continuous WebGL shot. Scroll progress (damped here)
 * drives the aircraft along a single flight path and the camera around it,
 * while sky, fog, light and ground crossfade through six chapters:
 * dusk departure → take-off → cloud white-out → golden hour above the deck →
 * the dark edge of the atmosphere → night approach over a lit city.
 * The only environment swaps (airport ↔ cloud sea ↔ city) happen inside the
 * white-out or the fade to night.
 */

const deg = THREE.MathUtils.degToRad;
const BANK = monotone([
  [0, 0],
  [0.44, 0],
  [0.5, -5],
  [0.58, 3],
  [0.64, 0],
  [0.72, -4],
  [0.8, 0],
  [0.86, -6],
  [0.92, 0],
  [1, 0],
]);

/** Pose of the aircraft at progress p. */
function planeAt(p: number) {
  const x = xOf(p);
  const alt = altOf(p);
  const e = 0.0015;
  const dx = xOf(p + e) - xOf(p - e);
  const dy = altOf(p + e) - altOf(p - e);
  const fpa = dx > 0.5 ? Math.atan2(dy, dx) : 0;
  const rot = smoothstep(0.214, LIFT, p) * deg(7.5);
  const air = smoothstep(0.25, 0.31, p);
  const aoa = deg(3 + 3 * smoothstep(0.86, 0.95, p));
  PLANE.pitch = rot + (fpa + aoa - rot) * air;
  // Rotating about the main gear lifts the centre a touch.
  PLANE.pos.set(x, GEAR_H + alt + rot * 0.6, 0);
  PLANE.ground = 1 - smoothstep(LIFT, LIFT + 0.012, p);
  PLANE.gear = clamp(1 - smoothstep(0.25, 0.285, p) + smoothstep(0.895, 0.93, p), 0, 1);
  PLANE.bank = deg(BANK(p));
}

const L = createLook();
const T = {
  dir: new THREE.Vector3(),
  cam: new THREE.Vector3(),
  fwd: new THREE.Vector3(),
  right: new THREE.Vector3(),
  up: new THREE.Vector3(),
  target: new THREE.Vector3(),
  worldUp: new THREE.Vector3(0, 1, 0),
  key: new THREE.Vector3(),
  fog: new THREE.Color(),
};
/** Azimuth of the hot sun Lightformer in the environment (see below). */
const ENV_SUN_PHI = Math.atan2(10, -18);

function Director({ reduced }: { reduced: boolean }) {
  const key = useRef<THREE.DirectionalLight>(null);
  const rim = useRef<THREE.DirectionalLight>(null);
  const under = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const first = useRef(true);

  useFrame((state, dt) => {
    const d = Math.min(dt, 0.05);
    if (first.current) {
      first.current = false;
      film.smooth = film.progress;
    } else {
      film.smooth = THREE.MathUtils.damp(film.smooth, film.progress, 3.2, d);
    }
    const p = film.smooth;
    const t = state.clock.elapsedTime;

    /* ---------------- grade ---------------- */
    sampleLook(p, L);
    U.uTime.value = t;
    U.uZenith.value.copy(L.zenith.display);
    U.uHorizon.value.copy(L.horizon.display);
    U.uHorizonSun.value.copy(L.horizonSun.display);
    U.uPlanet.value.copy(L.planet.display);
    U.uFogColor.value.copy(L.fog.display);
    U.uSunColor.value.copy(L.sun.display);
    U.uSunDir.value.copy(L.sunDir);
    U.uSunGlow.value = L.sunGlow;
    U.uWhite.value = L.white;
    U.uFogDensity.value = L.fogDensity;
    U.uStars.value = L.stars;
    U.uLimb.value = L.limb;
    U.uDip.value = L.dip;
    U.uCurve.value = L.curve;

    LIGHTS.airport = L.airport;
    LIGHTS.city = L.city;
    LIGHTS.landing = L.landing;
    LIGHTS.ground = L.ground;
    CLOUDS.lit.copy(L.cloudLit.display);
    CLOUDS.shade.copy(L.cloudShade.display);
    CLOUDS.valley.copy(L.cloudValley.display);
    CLOUDS.floor = L.cloudAlpha;
    CLOUDS.puffs = L.puffAlpha;
    GROUND.amb.copy(L.hemiSky.display).multiplyScalar(L.hemiInt);

    const scene = state.scene;
    const fog = scene.fog as THREE.FogExp2 | null;
    if (fog) {
      fog.color.copy(T.fog.copy(L.horizon.display).lerp(L.fog.display, Math.max(L.white, 0.35)));
      fog.density = L.fogDensity;
    }
    scene.environmentIntensity = L.env;
    // Turn the environment so its hot "sun" streak sits where the sun is.
    scene.environmentRotation.y = -THREE.MathUtils.degToRad(L.sunAz) - ENV_SUN_PHI;
    state.gl.toneMappingExposure = L.exposure;

    // Key light follows the sun, kept above the horizon so the airframe reads.
    T.key.copy(L.sunDir);
    T.key.y = Math.max(T.key.y, 0.2);
    T.key.normalize();
    if (key.current) {
      key.current.position.copy(T.key).multiplyScalar(100);
      key.current.color.copy(L.key.linear);
      key.current.intensity = L.keyInt;
    }
    if (rim.current) {
      rim.current.position.set(-T.key.x * 100, 60, -T.key.z * 100);
      rim.current.color.copy(L.hemiSky.linear);
      rim.current.intensity = 0.45 * L.hemiInt;
    }
    if (under.current) {
      under.current.color.copy(L.under.linear);
      under.current.intensity = L.underInt;
    }
    if (hemi.current) {
      hemi.current.color.copy(L.hemiSky.linear);
      hemi.current.groundColor.copy(L.hemiGround.linear);
      hemi.current.intensity = L.hemiInt;
    }

    /* ---------------- aircraft ---------------- */
    planeAt(p);
    GROUND.plane.copy(PLANE.pos);

    /* ---------------- camera ---------------- */
    const cam = state.camera as THREE.PerspectiveCamera;
    const aspect = state.size.width / state.size.height;
    const portrait = aspect < 0.9;
    let az = CAM.az(p);
    let el = CAM.el(p);
    let dist = CAM.dist(p);
    let fov = CAM.fov(p);
    if (!reduced) {
      const circling = 1 - smoothstep(0.1, 0.16, p);
      az += Math.sin(t * 0.11) * 3 + Math.sin(t * 0.07) * 9 * circling;
      el += Math.sin(t * 0.09 + 1) * 0.7;
      dist *= 1 + Math.sin(t * 0.13) * 0.025;
    }
    if (portrait) {
      dist *= clamp(0.95 / aspect, 1, 1.9);
      fov += 6;
    }
    const a = deg(az);
    const e = deg(el);
    T.dir.set(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a));
    T.cam.copy(PLANE.pos).addScaledVector(T.dir, dist);
    if (L.ground > 0.01) T.cam.y = Math.max(T.cam.y, 0.55);
    // Rumble on the take-off roll.
    if (!reduced && PLANE.ground > 0.01) {
      const k = (speedOf(p) / 6500) * PLANE.ground * 0.022;
      T.cam.y += Math.sin(t * 37) * k + Math.sin(t * 23.3) * k * 0.6;
      T.cam.z += Math.sin(t * 29.1) * k * 0.5;
    }

    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    // Rule-of-thirds framing: aim beside the aircraft so it sits off-centre.
    const nx = portrait ? 0 : CAM.ndcX(p);
    const ny = portrait ? 0.2 : CAM.ndcY(p);
    const tanV = Math.tan(deg(fov / 2));
    T.fwd.copy(PLANE.pos).sub(T.cam).normalize();
    T.right.crossVectors(T.fwd, T.worldUp).normalize();
    T.up.crossVectors(T.right, T.fwd);
    T.target
      .copy(PLANE.pos)
      .addScaledVector(T.right, -nx * dist * tanV * aspect)
      .addScaledVector(T.up, -ny * dist * tanV);
    cam.position.copy(T.cam);
    cam.up.set(0, 1, 0);
    cam.lookAt(T.target);
    cam.rotateZ(deg(CAM.roll(p)));
    cam.getWorldDirection(U.uCamFwd.value);
  }, -1);

  return (
    <>
      <hemisphereLight ref={hemi} args={["#6f6aa0", "#2c2030", 0.5]} />
      <directionalLight ref={key} position={[-50, 20, -80]} intensity={1.6} />
      <directionalLight ref={rim} position={[50, 60, 80]} intensity={0.3} />
      <directionalLight ref={under} position={[20, -100, 15]} intensity={0.2} />
    </>
  );
}

export default function FlightFilmScene({ active, lite, reduced }: { active: boolean; lite: boolean; reduced: boolean }) {
  const dep = useMemo(() => departureLights(lite), [lite]);
  const destRunway = useMemo(() => destinationRunwayLights(lite), [lite]);
  const city = useMemo(() => cityLights(lite), [lite]);
  const { dpr, monitor } = useAdaptiveDpr(true);
  return (
    <Canvas
      frameloop={active ? "always" : "never"}
      dpr={dpr}
      camera={{ fov: 36, near: 0.3, far: 7000, position: [14, 1, 8] }}
      gl={{ antialias: !lite, powerPreference: "high-performance", toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1 }}
      onCreated={({ gl }) => readPointLimit(gl)}
    >
      {monitor}
      <fogExp2 attach="fog" args={["#6a5672", 0.002]} />
      <Director reduced={reduced} />
      <FilmSky />
      <FilmGround lite={lite} />
      <Terminal />
      <LightField data={dep} channel="airport" />
      <LightField data={dep} channel="airport" reflect />
      <LightField data={destRunway} channel="city" />
      <LightField data={destRunway} channel="city" reflect />
      <LightField data={city} channel="city" />
      <CloudFloor lite={lite} />
      <CloudPuffs lite={lite} />
      <PlaneRig />
      <Suspense fallback={null}>
        <Environment files="/hdri/dusk_1k.hdr" resolution={256} frames={1}>
          <Lightformer form="rect" intensity={4} color="#ff9663" position={[-20, 0.5, -12]} rotation-y={Math.PI / 3} scale={[50, 5, 1]} />
          <Lightformer form="rect" intensity={1.4} color="#e88a8a" position={[0, 0, -24]} scale={[60, 6, 1]} />
          <Lightformer form="rect" intensity={1.1} color="#b48fb0" position={[22, 1, 6]} rotation-y={-Math.PI / 2} scale={[50, 8, 1]} />
          <Lightformer form="rect" intensity={0.9} color="#7c78b4" position={[0, 18, 0]} rotation-x={Math.PI / 2} scale={[60, 60, 1]} />
          <Lightformer form="rect" intensity={0.8} color="#c58aa0" position={[0, -12, 0]} rotation-x={-Math.PI / 2} scale={[60, 60, 1]} />
          {/* Hot sun streak: the environment is rotated each frame to keep it on the sun. */}
          <Lightformer form="ring" intensity={12} color="#ffd2a6" position={[-18, 3, -10]} scale={3} />
          <Lightformer form="rect" intensity={3} color="#ffe2c4" position={[10, 6, 14]} scale={[10, 0.8, 1]} />
        </Environment>
      </Suspense>
    </Canvas>
  );
}
