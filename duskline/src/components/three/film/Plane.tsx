"use client";

import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { Airliner } from "../Airliner";
import { LightField } from "./Lights";
import type { LightData } from "./places";

/** Aircraft pose for this frame, written by the director. */
export const PLANE = {
  pos: new THREE.Vector3(0, 1.95, 0),
  pitch: 0,
  bank: 0,
  /** 1 = gear down and locked, 0 = stowed. */
  gear: 1,
  /** 1 on the ground: cancels the Airliner's idle float so wheels stay planted. */
  ground: 1,
};

const rubber = new THREE.MeshStandardMaterial({ color: "#0b0c10", roughness: 0.85, metalness: 0 });
const strut = new THREE.MeshStandardMaterial({ color: "#9aa0ad", roughness: 0.35, metalness: 0.9 });
const hub = new THREE.MeshStandardMaterial({ color: "#c9c4bb", roughness: 0.3, metalness: 1 });

function Wheel({ x, y, z, r, w }: { x: number; y: number; z: number; r: number; w: number }) {
  return (
    <group position={[x, y, z]} rotation={[Math.PI / 2, 0, 0]}>
      <mesh material={rubber}>
        <cylinderGeometry args={[r, r, w, 20]} />
      </mesh>
      <mesh material={hub}>
        <cylinderGeometry args={[r * 0.55, r * 0.55, w + 0.01, 16]} />
      </mesh>
    </group>
  );
}

/** Simple tricycle gear: nose twin and two four-wheel bogies. */
function Gear() {
  return (
    <>
      <group position={[4.7, 0, 0]}>
        <mesh position={[0, -1.2, 0]} material={strut}>
          <cylinderGeometry args={[0.055, 0.055, 0.95, 10]} />
        </mesh>
        <Wheel x={0} y={-1.72} z={0.14} r={0.23} w={0.13} />
        <Wheel x={0} y={-1.72} z={-0.14} r={0.23} w={0.13} />
      </group>
      {[1, -1].map((s) => (
        <group key={s} position={[-0.7, 0, s * 1.05]}>
          <mesh position={[0, -1.15, 0]} material={strut}>
            <cylinderGeometry args={[0.08, 0.08, 0.8, 10]} />
          </mesh>
          <mesh position={[0, -1.58, 0]} rotation={[0, 0, Math.PI / 2]} material={strut}>
            <cylinderGeometry args={[0.05, 0.05, 1.2, 8]} />
          </mesh>
          {[0.42, -0.42].map((x) =>
            [0.2, -0.2].map((z) => <Wheel key={`${x}${z}`} x={x} y={-1.65} z={z} r={0.3} w={0.16} />)
          )}
        </group>
      ))}
    </>
  );
}

function landingLights(): LightData {
  const pts = [
    [4.75, -1.05, 0, 1.9],
    [1.5, -0.62, 1.45, 2.3],
    [1.5, -0.62, -1.45, 2.3],
  ];
  return {
    pos: new Float32Array(pts.flatMap((p) => [p[0], p[1], p[2]])),
    col: new Float32Array(pts.flatMap(() => [2.2, 2.05, 1.85])),
    size: new Float32Array(pts.map((p) => p[3])),
    kind: new Float32Array(pts.length),
    phase: new Float32Array(pts.length),
    count: pts.length,
  };
}

export function PlaneRig() {
  const outer = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const gear = useRef<THREE.Group>(null);
  const lights = useMemo(() => landingLights(), []);

  useFrame(({ clock }) => {
    const o = outer.current;
    if (!o) return;
    o.position.copy(PLANE.pos);
    o.rotation.set(PLANE.bank, 0, PLANE.pitch, "YZX");
    // Airliner floats on sin(t·0.55)·0.06; cancel it while rolling on wheels.
    if (body.current) body.current.position.y = -Math.sin(clock.elapsedTime * 0.55) * 0.06 * PLANE.ground;
    const g = gear.current;
    if (g) {
      const k = PLANE.gear;
      g.visible = k > 0.01;
      // Fold up into the belly.
      g.scale.set(1, Math.max(k, 0.01), 1);
    }
  });

  return (
    <group ref={outer}>
      <group ref={body}>
        <Airliner variant="widebody" />
      </group>
      <group ref={gear}>
        <Gear />
      </group>
      <LightField data={lights} channel="landing" directional />
    </group>
  );
}
