"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { dprRange } from "@/lib/quality";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Lightformer, Trail } from "@react-three/drei";
import { Airliner, wingtipOf, type AircraftVariant } from "./Airliner";
import { ScrollTrigger } from "@/lib/scroll";

/**
 * After the pinned flight section, the Duskline aircraft keeps appearing
 * between sections as short, self-running fly-bys, like cuts in a film:
 *
 *   → Economy       single-aisle twinjet climbs out across the letterbox
 *   → Premium       wide-body flagship crosses the title with a barrel roll
 *   → First Suite   four-engine jumbo dives at the doors and pulls up
 *   → Observatory   double-decker climbs into the stars
 *   → Booking       the flagship sweeps in and leaves for the horizon
 *
 * Each flight is triggered once its section comes into view and plays in
 * time (not scrubbed), so the plane never hangs mid-screen when the reader
 * stops scrolling. Scrolling back up plays the flight in reverse. Wingtip
 * contrails make the motion legible.
 */

const FOV = 30;
const CAM_Z = 30;
const PLANE_SCALE = 0.3;

type FlightDef = {
  /** Which Duskline airframe flies this pass. */
  variant: AircraftVariant;
  /** Section whose arrival triggers the flight. */
  sel: string;
  /** Trigger when the section's top reaches this fraction of the viewport. */
  at: number;
  duration: number;
  /** Barrel rolls during the pass. */
  rolls?: number;
  points: (o: Frame) => THREE.Vector3[];
};

type Frame = { w: (z: number) => number; h: (z: number) => number; narrow: boolean };

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const FLIGHTS: FlightDef[] = [
  {
    variant: "narrowbody",
    sel: '[aria-label="Economy"]',
    at: 0.55,
    duration: 2.8,
    points: ({ w, narrow }) => [
      V(-w(6) - 6, -12, 6),
      V(narrow ? -1 : -5, -2.5, 8),
      V(narrow ? 1 : 4, 2, 2),
      V(w(-14) + 8, 10, -14),
    ],
  },
  {
    variant: "widebody",
    sel: '[aria-label="Premium"]',
    at: 0.6,
    duration: 3,
    rolls: 1,
    points: ({ w, narrow }) => [
      V(w(-8) + 8, 5, -8),
      V(narrow ? 2 : 6, 4.5, 3),
      V(narrow ? -2 : -6, 3.5, 4),
      V(-w(-8) - 8, 2, -8),
    ],
  },
  {
    variant: "jumbo",
    sel: '[aria-label="First Suite"]',
    at: 0.5,
    duration: 2.8,
    points: ({ w, narrow }) => [
      V(-w(-6) - 8, 7, -6),
      V(narrow ? -1 : -3, -1.5, 6),
      V(narrow ? 0.5 : 1.5, -3.2, 9),
      V(w(-16) + 10, 6, -16),
    ],
  },
  {
    variant: "superjumbo",
    sel: "#observatory",
    at: 0.55,
    duration: 3.2,
    points: ({ h, narrow }) => [
      V(narrow ? -3 : -10, -h(4) - 8, 4),
      V(narrow ? -1 : -3, -2, 7),
      V(narrow ? 0 : 0.5, 4, 0),
      V(narrow ? 1 : 3, h(-30) + 14, -30),
    ],
  },
  {
    variant: "widebody",
    sel: "#board",
    at: 0.55,
    duration: 4,
    points: ({ w, h, narrow }) => [
      V(w(-6) + 8, 9, -6),
      V(narrow ? 1.5 : 6, 2.5, 5),
      V(narrow ? 0 : -2, 1.5, -20),
      V(narrow ? 0 : 2, h(-120) * 0.55, -120),
    ],
  },
];

function frame(aspect: number): Frame {
  const t = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  return {
    h: (z) => (CAM_Z - z) * t,
    w: (z) => (CAM_Z - z) * t * aspect,
    narrow: aspect < 0.9,
  };
}

/** Slow through the middle of a pass, quick at the edges. */
const pace = (t: number) => t + (0.42 * Math.sin(2 * Math.PI * t)) / (2 * Math.PI);

type Active = { id: number; variant: AircraftVariant; curve: THREE.CatmullRomCurve3; rolls: number; duration: number; reverse: boolean };

const tmp = {
  p: new THREE.Vector3(),
  t: new THREE.Vector3(),
  t2: new THREE.Vector3(),
  up: new THREE.Vector3(0, 1, 0),
  x: new THREE.Vector3(),
  y: new THREE.Vector3(),
  z: new THREE.Vector3(),
  m: new THREE.Matrix4(),
  q: new THREE.Quaternion(),
  roll: new THREE.Quaternion(),
};

function Flyby({ flight, onDone }: { flight: Active; onDone: () => void }) {
  const group = useRef<THREE.Group>(null);
  const inner = useRef<THREE.Group>(null);
  const bank = useRef(0);
  const done = useRef(false);
  const start = useRef(-1);

  useFrame((state, dt) => {
    const g = group.current;
    if (!g) return;
    const d = Math.min(dt, 0.05);
    if (start.current < 0) start.current = state.clock.elapsedTime;
    const raw = (state.clock.elapsedTime - start.current) / flight.duration;
    // Linger off-screen briefly so the contrails can dissolve.
    if (raw >= 1.4 && !done.current) {
      done.current = true;
      onDone();
    }
    const t = THREE.MathUtils.clamp(raw, 0, 1);
    let u = pace(t);
    if (flight.reverse) u = 1 - u;
    const curve = flight.curve;

    curve.getPoint(u, tmp.p);
    const e = 0.01;
    const ua = THREE.MathUtils.clamp(u, e, 1 - 2 * e);
    curve.getTangent(ua, tmp.t);
    curve.getTangent(ua + e, tmp.t2);
    if (flight.reverse) {
      tmp.t.negate();
      tmp.t2.negate();
    }

    // Nose (+X) along the direction of travel, starboard (+Z) = nose × up.
    tmp.x.copy(tmp.t).normalize();
    tmp.z.crossVectors(tmp.x, tmp.up);
    if (tmp.z.lengthSq() < 1e-4) tmp.z.set(0, 0, 1);
    tmp.z.normalize();
    tmp.y.crossVectors(tmp.z, tmp.x).normalize();
    tmp.m.makeBasis(tmp.x, tmp.y, tmp.z);
    tmp.q.setFromRotationMatrix(tmp.m);

    // Bank into turns, plus any barrel rolls in the middle of the pass.
    const lateral = (tmp.t2.sub(tmp.t).dot(tmp.z) / e) * (flight.reverse ? -1 : 1);
    bank.current = THREE.MathUtils.damp(bank.current, THREE.MathUtils.clamp(-lateral * 0.5, -0.9, 0.9), 4, d);
    const rollT = THREE.MathUtils.smoothstep(t, 0.3, 0.72);
    const angle = bank.current + rollT * flight.rolls * Math.PI * 2 * (flight.reverse ? -1 : 1);
    tmp.roll.setFromAxisAngle(tmp.x, angle);
    tmp.q.premultiply(tmp.roll);

    g.position.copy(tmp.p);
    if (raw <= 0.001) g.quaternion.copy(tmp.q);
    else g.quaternion.slerp(tmp.q, 1 - Math.exp(-10 * d));

    const aspect = state.size.width / state.size.height;
    inner.current?.scale.setScalar(PLANE_SCALE * (aspect < 0.9 ? 0.6 : 1));

    // A whisper of pointer parallax.
    const cam = state.camera;
    cam.position.x = THREE.MathUtils.damp(cam.position.x, state.pointer.x * 0.6, 2, d);
    cam.position.y = THREE.MathUtils.damp(cam.position.y, state.pointer.y * 0.4, 2, d);
    cam.lookAt(0, 0, 0);
  });

  const tip = wingtipOf(flight.variant);
  const trail = { width: 1.1, length: 7, decay: 1.2, attenuation: (w: number) => w * w } as const;
  return (
    <group ref={group}>
      <group ref={inner} scale={PLANE_SCALE}>
        <Airliner variant={flight.variant} />
        {[1, -1].map((s) => (
          <Trail key={s} {...trail} color="#f6dcc4">
            <mesh position={[tip[0], tip[1], s * tip[2]]}>
              <sphereGeometry args={[0.001, 4, 4]} />
              <meshBasicMaterial transparent opacity={0} />
            </mesh>
          </Trail>
        ))}
      </group>
    </group>
  );
}

export default function FlightCompanion() {
  const [active, setActive] = useState<Active | null>(null);
  // The fly-by layer covers the whole screen on top of other 3D scenes, so it
  // renders at the light-scene floor and only while a plane is in flight.
  const [dpr] = useState(() => dprRange(true)[0]);
  const lastY = useRef(0);
  const triggers = useRef<{ y: number; def: FlightDef }[]>([]);
  const seq = useRef(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const measure = () => {
      triggers.current = FLIGHTS.flatMap((def) => {
        const el = document.querySelector<HTMLElement>(def.sel);
        if (!el) return [];
        const top = el.getBoundingClientRect().top + window.scrollY;
        return [{ y: top - window.innerHeight * def.at, def }];
      });
    };

    const launch = (def: FlightDef, reverse: boolean) => {
      const f = frame(window.innerWidth / window.innerHeight);
      const curve = new THREE.CatmullRomCurve3(def.points(f), false, "centripetal");
      seq.current += 1;
      setActive({ id: seq.current, variant: def.variant, curve, rolls: def.rolls ?? 0, duration: def.duration, reverse });
    };

    const onScroll = () => {
      const y = window.scrollY;
      const prev = lastY.current;
      lastY.current = y;
      // Big jumps (anchor links, "scroll to") skip the in-between flights
      // and only play the last one crossed.
      const crossed = triggers.current.filter((t) => (prev < t.y && y >= t.y) || (prev > t.y && y <= t.y));
      if (!crossed.length) return;
      const down = y > prev;
      const pick = down ? crossed[crossed.length - 1] : crossed[0];
      launch(pick.def, !down);
    };

    measure();
    lastY.current = window.scrollY;
    ScrollTrigger.addEventListener("refresh", measure);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      ScrollTrigger.removeEventListener("refresh", measure);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[35]" style={{ visibility: active ? "visible" : "hidden" }}>
      <Canvas
        frameloop={active ? "always" : "never"}
        dpr={dpr}
        camera={{ fov: FOV, near: 0.5, far: 500, position: [0, 0, CAM_Z] }}
        gl={{ alpha: true, antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.1 }}
        style={{ pointerEvents: "none" }}
      >
        <hemisphereLight args={["#b7acd6", "#4a3350", 0.6]} />
        <directionalLight position={[-15, 11, -8]} color="#ffb184" intensity={2.2} />
        <directionalLight position={[8, 10, 12]} color="#d6c9f0" intensity={0.8} />
        <directionalLight position={[4, -8, 6]} color="#e39a8a" intensity={0.35} />
        <Environment files="/hdri/dusk_1k.hdr" resolution={256} frames={1} environmentIntensity={0.9}>
          <Lightformer form="rect" intensity={4} color="#ff9663" position={[-20, 0.5, -12]} rotation-y={Math.PI / 3} scale={[50, 5, 1]} />
          <Lightformer form="rect" intensity={1.1} color="#b48fb0" position={[22, 1, 6]} rotation-y={-Math.PI / 2} scale={[50, 8, 1]} />
          <Lightformer form="ring" intensity={10} color="#ffd2a6" position={[-18, 3, -10]} scale={3} />
          <Lightformer form="rect" intensity={3} color="#ffe2c4" position={[10, 6, 14]} scale={[10, 0.8, 1]} />
        </Environment>
        {active && <Flyby key={active.id} flight={active} onDone={() => setActive((a) => (a?.id === active.id ? null : a))} />}
      </Canvas>
    </div>
  );
}
