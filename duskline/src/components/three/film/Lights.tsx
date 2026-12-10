"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { U } from "./shaders";
import type { LightData } from "./places";

/** Per-group light intensity, written by the director every frame. */
export const LIGHTS = { airport: 0, city: 0, landing: 0, ground: 0 };
export type LightChannel = keyof typeof LIGHTS;

/**
 * Instanced emissive point lights: runway edges, approach strobes, city
 * grid. Sized in world units with a pixel floor so far lights stay crisp.
 * `reflect` draws the same lights mirrored under the wet tarmac as
 * vertical streaks (the ground does not write depth, so they show through).
 */
export function LightField({
  data,
  channel,
  reflect = false,
  directional = false,
  gain = 1,
}: {
  data: LightData;
  channel: LightChannel;
  reflect?: boolean;
  directional?: boolean;
  gain?: number;
}) {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(data.pos, 3));
    g.setAttribute("aColor", new THREE.BufferAttribute(data.col, 3));
    g.setAttribute("aSize", new THREE.BufferAttribute(data.size, 1));
    g.setAttribute("aKind", new THREE.BufferAttribute(data.kind, 1));
    g.setAttribute("aPhase", new THREE.BufferAttribute(data.phase, 1));
    return g;
  }, [data]);

  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          ...U,
          uInt: { value: 1 },
          uPx: { value: 1000 },
          uMinPx: { value: 2 },
          uMaxPx: { value: 90 },
          uMaxHalo: { value: 256 },
          uReflect: { value: reflect ? 1 : 0 },
          uDirectional: { value: directional ? 1 : 0 },
        },
        vertexShader: /* glsl */ `
          attribute vec3 aColor;
          attribute float aSize, aKind, aPhase;
          uniform float uTime, uInt, uPx, uMinPx, uMaxPx, uMaxHalo, uReflect, uDirectional;
          uniform float uFogDensity;
          varying vec3 vCol;
          varying float vHalo;
          float fogAmt(float d, float k){ float f = uFogDensity * d * k; return 1.0 - exp(-f * f); }
          void main(){
            vec3 p = position;
            if (uReflect > 0.5) p.y = -p.y - 0.05;
            vec4 world = modelMatrix * vec4(p, 1.0);
            vec4 mv = viewMatrix * world;
            float dist = max(-mv.z, 0.01);
            float px = aSize * uPx / dist;
            float I = 1.0;
            if (aKind > 0.5 && aKind < 1.5) {
              float ph = fract(uTime * 2.0 - aPhase);
              I = (smoothstep(0.0, 0.015, ph) * (1.0 - smoothstep(0.015, 0.09, ph))) * 1.6;
            } else if (aKind > 1.5 && aKind < 2.5) {
              I = 0.25 + 0.75 * pow(0.5 + 0.5 * sin(uTime * 2.4 + aPhase * 6.283), 8.0);
            } else if (aKind > 2.5 && aKind < 3.5) {
              I = 0.75 + 0.25 * sin(uTime * (3.0 + aPhase * 4.0) + aPhase * 30.0);
            }
            vHalo = aKind > 3.5 ? 1.0 : 0.0;
            if (vHalo < 0.5 && px < uMinPx) { I *= pow(px / uMinPx, 0.7); px = uMinPx; }
            gl_PointSize = vHalo > 0.5 ? min(px, uMaxHalo) : min(px, uMaxPx);
            if (uDirectional > 0.5) {
              vec3 fwd = normalize((modelMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
              I *= 0.12 + smoothstep(-0.1, 0.75, dot(normalize(cameraPosition - world.xyz), fwd)) * 1.4;
            }
            // Don't let a light right beside the lens blow out the frame.
            if (vHalo < 0.5) I *= smoothstep(1.2, 5.0, dist);
            float fog = fogAmt(dist, vHalo > 0.5 ? 0.45 : 0.6);
            vCol = aColor * I * uInt * (1.0 - fog) * (uReflect > 0.5 ? 0.3 : 1.0);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uReflect;
          varying vec3 vCol;
          varying float vHalo;
          void main(){
            vec2 q = gl_PointCoord * 2.0 - 1.0;
            if (uReflect > 0.5) q *= vec2(2.8, 0.5);
            float r2 = dot(q, q);
            float r = sqrt(r2);
            float a;
            if (vHalo > 0.5) a = pow(max(1.0 - r, 0.0), 2.2);
            else a = (exp(-r2 * 26.0) * 1.7 + exp(-r * 5.0) * 0.32) * (1.0 - smoothstep(0.75, 1.0, r));
            gl_FragColor = vec4(vCol * a, 1.0);
          }
        `,
      }),
    [reflect, directional]
  );
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat]
  );

  const ref = useRef<THREE.Points>(null);
  useFrame((state) => {
    const pts = ref.current;
    if (!pts) return;
    const k = LIGHTS[channel] * (reflect ? LIGHTS.ground : 1) * gain;
    pts.visible = k > 0.003;
    if (!pts.visible) return;
    const m = pts.material as THREE.ShaderMaterial;
    const cam = state.camera as THREE.PerspectiveCamera;
    const dpr = state.gl.getPixelRatio();
    m.uniforms.uInt.value = k;
    m.uniforms.uPx.value = (state.size.height * dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)));
    m.uniforms.uMinPx.value = 1.7 * dpr;
    m.uniforms.uMaxPx.value = 72 * dpr;
    m.uniforms.uMaxHalo.value = Math.min(MAX_POINT, 380 * dpr);
  });
  return <points ref={ref} geometry={geo} material={mat} frustumCulled={false} renderOrder={reflect ? -6 : 2} />;
}

let MAX_POINT = 256;
/** Read the GPU's point-size ceiling once (halos are large). */
export function readPointLimit(gl: THREE.WebGLRenderer) {
  const ctx = gl.getContext();
  const r = ctx.getParameter(ctx.ALIASED_POINT_SIZE_RANGE) as Float32Array | null;
  if (r && r[1]) MAX_POINT = r[1];
}
