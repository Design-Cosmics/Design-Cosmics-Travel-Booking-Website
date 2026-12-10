"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { SKY, U } from "./shaders";

/** Camera-centred sky dome: gradient, sun, stars, limb and white-out. */
export function FilmSky() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: U,
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main(){
            vDir = normalize((modelMatrix * vec4(position, 1.0)).xyz - cameraPosition);
            vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            gl_Position = p.xyww;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          varying vec3 vDir;
          ${SKY}
          float h1(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453); }
          void main(){
            vec3 d = normalize(vDir);
            vec3 col = skyColor(d);
            float rel = horizonRel(d);
            // Stars: two cell scales for a natural spread of brightness.
            vec3 c1 = floor(d * 420.0);
            float r1 = h1(c1);
            float st = step(0.9972, r1) * (0.5 + 0.5 * sin(uTime * (1.5 + r1 * 3.0) + r1 * 40.0));
            vec3 c2 = floor(d * 160.0);
            float st2 = step(0.9985, h1(c2 + 7.0)) * 1.6;
            float mask = smoothstep(0.02, 0.22, rel);
            col += vec3(0.86, 0.9, 1.0) * (st * 0.55 + st2) * mask * uStars * (1.0 - uWhite);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    []
  );
  useEffect(() => () => mat.dispose(), [mat]);
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ camera }) => ref.current?.position.copy(camera.position));
  return (
    <mesh ref={ref} material={mat} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[900, 48, 24]} />
    </mesh>
  );
}
