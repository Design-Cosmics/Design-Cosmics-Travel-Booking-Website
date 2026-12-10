"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { NOISE, SKY, U, defines, mulberry } from "./shaders";
import { CLOUD_TOP, xOf } from "./timeline";

/** Along-track span of the climb through the deck. */
const LAYER_X: [number, number] = [xOf(0.315), xOf(0.42)];

/** Cloud grade, written by the director. */
export const CLOUDS = {
  lit: new THREE.Color(),
  shade: new THREE.Color(),
  valley: new THREE.Color(),
  floor: 0,
  puffs: 0,
};

const WORLEY = /* glsl */ `
  vec2 hash2(vec2 p){
    p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
    return fract(sin(p) * 43758.5453);
  }
  float puff(vec2 p){
    vec2 i = floor(p), f = fract(p);
    float acc = 0.0;
    for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++){
      vec2 g = vec2(float(x), float(y));
      vec2 o = hash2(i + g);
      vec2 r = g + 0.1 + o * 0.8 - f;
      float rad = 0.55 + 0.35 * o.x;
      float d = dot(r, r) / (rad * rad);
      acc = max(acc, sqrt(max(0.0, 1.0 - d)));
    }
    return acc;
  }
`;

/**
 * Cumulus sea seen from above (after Atmosphere.tsx's CloudSea), re-graded
 * per frame so it can burn gold, then cool and dissolve into the night.
 */
export function CloudFloor({ lite }: { lite: boolean }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        defines: defines(lite),
        uniforms: {
          ...U,
          uLit: { value: new THREE.Color() },
          uShade: { value: new THREE.Color() },
          uValley: { value: new THREE.Color() },
          uAlpha: { value: 0 },
          uY: { value: CLOUD_TOP },
        },
        vertexShader: /* glsl */ `
          varying vec3 vWorld;
          void main(){
            vec4 w = modelMatrix * vec4(position, 1.0);
            vWorld = w.xyz;
            gl_Position = projectionMatrix * viewMatrix * w;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime, uAlpha, uY;
          uniform vec3 uLit, uShade, uValley;
          varying vec3 vWorld;
          ${NOISE}
          ${WORLEY}
          ${SKY}
          float coverage(vec2 w){
            vec2 q = vec2(fbm(w * 0.018 + vec2(0.0, uTime * 0.002)), fbm(w * 0.018 + vec2(5.2, 1.3)));
            return 0.6 + 0.4 * smoothstep(0.2, 0.52, fbm(w * 0.022 + q * 1.6));
          }
          float heightAt(vec2 w){
            float c = coverage(w);
            vec2 warp = vec2(fbm(w * 0.05), fbm(w * 0.05 + 9.1)) * 6.0;
            vec2 ww = w + warp;
            float h = puff(ww * 0.075) * 0.46 + puff(ww * 0.16 + 3.1) * 0.32 + puff(ww * 0.36 + 7.7) * 0.2;
            h -= (fbm(ww * 0.7) - 0.45) * 0.22;
            return smoothstep(0.18, 0.95, c * (0.25 + h));
          }
          void main(){
            if (cameraPosition.y < uY + 0.5) discard;
            vec2 w = vWorld.xz * 0.9 + vec2(uTime * 0.4, 0.0);
            vec3 view = normalize(vWorld - cameraPosition);
            float dist = length(vWorld.xz - cameraPosition.xz);
            float h0 = heightAt(w);
            w -= view.xz / max(-view.y, 0.2) * h0 * 0.9;
            float h = heightAt(w);
            float e = 0.35 + dist * 0.004;
            float hx = heightAt(w + vec2(e, 0.0));
            float hz = heightAt(w + vec2(0.0, e));
            vec3 n = normalize(vec3(-(hx - h) / e * 4.0, 1.0, -(hz - h) / e * 4.0));
            vec3 L = normalize(vec3(uSunDir.x, 0.3, uSunDir.z));
            float diff = clamp(dot(n, L) * 0.75 + 0.3, 0.0, 1.0);
            float shadow = clamp(1.0 - (heightAt(w + L.xz * 2.2) - h) * 3.2, 0.25, 1.0);
            float rim = pow(1.0 - clamp(dot(n, -view), 0.0, 1.0), 3.0) * clamp(dot(view.xz, normalize(uSunDir.xz + 1e-5)) * 0.5 + 0.5, 0.0, 1.0);

            vec3 gold = uLit * vec3(1.05, 1.08, 1.0) + vec3(0.04, 0.03, 0.0);
            vec3 col = mix(uValley, uShade, smoothstep(0.05, 0.55, h));
            col = mix(col, uLit, diff * shadow * smoothstep(0.15, 0.9, h));
            col = mix(col, gold, pow(diff * shadow, 4.0) * smoothstep(0.5, 1.0, h) * 0.55);
            col += rim * uLit * 0.35 * smoothstep(0.2, 0.7, h);

            float hz0 = smoothstep(60.0, 340.0, dist);
            col = mix(col, fogTint(view) * 0.96, hz0);
            col = mix(col, uFogColor, uWhite * 0.85);
            gl_FragColor = vec4(col, uAlpha);
          }
        `,
      }),
    [lite]
  );
  useEffect(() => () => mat.dispose(), [mat]);
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ camera }) => {
    const m = ref.current;
    if (!m) return;
    m.visible = CLOUDS.floor > 0.002 && camera.position.y > CLOUD_TOP;
    if (!m.visible) return;
    m.position.set(camera.position.x, CLOUD_TOP, camera.position.z);
    const u = (m.material as THREE.ShaderMaterial).uniforms;
    u.uAlpha.value = CLOUDS.floor;
    u.uLit.value.copy(CLOUDS.lit);
    u.uShade.value.copy(CLOUDS.shade);
    u.uValley.value.copy(CLOUDS.valley);
  });
  return (
    <mesh ref={ref} material={mat} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-5} frustumCulled={false}>
      <planeGeometry args={[900, 900, 1, 1]} />
    </mesh>
  );
}

/**
 * Billboard cloud puffs at fixed world positions: a dense band inside the
 * climb (they flash past the camera) and a scattering of turrets on the
 * cumulus sea for parallax at cruise.
 */
export function CloudPuffs({ lite }: { lite: boolean }) {
  const geo = useMemo(() => {
    const rnd = mulberry(17);
    const nLayer = lite ? 70 : 150;
    const nSea = lite ? 40 : 90;
    const n = nLayer + nSea;
    const g = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    g.index = quad.index;
    g.setAttribute("position", quad.getAttribute("position"));
    g.setAttribute("uv", quad.getAttribute("uv"));
    const data = new Float32Array(n * 4);
    const seeds = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const sea = i >= nLayer;
      const near = rnd() < 0.55;
      const z = (rnd() * 2 - 1) * (sea ? 190 : near ? 34 : 80);
      data[i * 4] = sea ? LAYER_X[1] - 150 + rnd() * 3200 : LAYER_X[0] + rnd() * (LAYER_X[1] - LAYER_X[0]);
      data[i * 4 + 1] = sea ? CLOUD_TOP - 5 + rnd() * 8 : 46 + rnd() * 56;
      data[i * 4 + 2] = sea && Math.abs(z) < 12 ? z + Math.sign(z || 1) * 14 : z;
      data[i * 4 + 3] = sea ? 16 + rnd() * 18 : 12 + rnd() * 24;
      seeds[i] = rnd();
    }
    g.setAttribute("aPuff", new THREE.InstancedBufferAttribute(data, 4));
    g.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 1));
    g.instanceCount = n;
    return g;
  }, [lite]);

  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        defines: defines(true),
        uniforms: {
          ...U,
          uLit: { value: new THREE.Color() },
          uShade: { value: new THREE.Color() },
          uAlpha: { value: 0 },
        },
        vertexShader: /* glsl */ `
          attribute vec4 aPuff;
          attribute float aSeed;
          varying vec2 vUv;
          varying float vSeed;
          varying float vDist;
          varying vec3 vView;
          void main(){
            vUv = uv;
            vSeed = aSeed;
            vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
            vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
            vec3 p = aPuff.xyz + (right * position.x * 1.5 + up * position.y * 0.85) * aPuff.w;
            vDist = length(aPuff.xyz - cameraPosition);
            vView = normalize(aPuff.xyz - cameraPosition);
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uAlpha;
          uniform vec3 uLit, uShade;
          varying vec2 vUv;
          varying float vSeed;
          varying float vDist;
          varying vec3 vView;
          ${NOISE}
          ${SKY}
          void main(){
            vec2 p = vUv - 0.5;
            float n = fbm(vUv * 3.2 + vSeed * 17.0);
            float r = length(p * vec2(1.0, 1.3)) + (n - 0.5) * 0.34;
            float a = 1.0 - smoothstep(0.16, 0.46, r);
            float top = smoothstep(0.2, 0.85, vUv.y + (n - 0.5) * 0.4);
            vec3 col = mix(uShade, uLit, top);
            col = mix(col, uFogColor * 1.04, uWhite * 0.7);
            col = mix(col, fogTint(vView), fogAmount(vDist, 0.8) * (1.0 - uWhite));
            float fade = smoothstep(2.5, 16.0, vDist) * (1.0 - smoothstep(360.0, 520.0, vDist));
            gl_FragColor = vec4(col, a * fade * uAlpha * 0.62);
          }
        `,
      }),
    []
  );
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat]
  );
  const ref = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    m.visible = CLOUDS.puffs > 0.002;
    if (!m.visible) return;
    const u = (m.material as THREE.ShaderMaterial).uniforms;
    u.uAlpha.value = CLOUDS.puffs;
    u.uLit.value.copy(CLOUDS.lit);
    u.uShade.value.copy(CLOUDS.shade);
  });
  return <mesh ref={ref} geometry={geo} material={mat} frustumCulled={false} renderOrder={1} />;
}
