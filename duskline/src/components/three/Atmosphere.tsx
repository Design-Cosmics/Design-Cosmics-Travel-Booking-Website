"use client";

import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";

export const SUN_DIR = new THREE.Vector3(-0.86, 0.05, -0.5).normalize();

const NOISE = /* glsl */ `
  float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    vec2 u = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
  }
  float fbm(vec2 p){
    float v = 0.0, a = 0.5;
    mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
    for (int i = 0; i < 6; i++){ v += a*noise(p); p = m*p; a *= 0.5; }
    return v;
  }
  // Four octaves: enough for the broad coverage and warp fields, whose finer
  // octaves are invisible after smoothing — and a third cheaper per call.
  float fbm4(vec2 p){
    float v = 0.0, a = 0.5;
    mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
    for (int i = 0; i < 4; i++){ v += a*noise(p); p = m*p; a *= 0.5; }
    return v;
  }
`;

/** Dusk sky shared by the dome and the cloud fog so the horizon is seamless. */
const SKY = /* glsl */ `
  uniform vec3 uSun;
  vec3 skyColor(vec3 d){
    float h = d.y;
    float s = max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(uSun.x, 0.0, uSun.z))), 0.0);
    vec3 horizonWarm = vec3(0.99, 0.56, 0.40);
    vec3 horizonCool = vec3(0.62, 0.42, 0.55);
    vec3 horizon = mix(horizonCool, horizonWarm, pow(s, 2.2));
    vec3 band = mix(vec3(0.44, 0.33, 0.52), vec3(0.62, 0.40, 0.50), pow(s, 3.0));
    vec3 upper = vec3(0.21, 0.20, 0.38);
    vec3 zenith = vec3(0.07, 0.09, 0.20);
    vec3 col = mix(horizon, band, smoothstep(-0.01, 0.09, h));
    col = mix(col, upper, smoothstep(0.08, 0.32, h));
    col = mix(col, zenith, smoothstep(0.3, 0.85, h));
    float sun = max(dot(d, uSun), 0.0);
    col += vec3(1.0, 0.55, 0.32) * pow(sun, 10.0) * 0.55 * (1.0 - smoothstep(0.0, 0.35, h));
    col += vec3(1.0, 0.8, 0.6) * pow(sun, 300.0) * 0.8;
    return col;
  }
`;

export function SkyDome() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: { uSun: { value: SUN_DIR } },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main(){
            vDir = normalize((modelMatrix * vec4(position, 1.0)).xyz - cameraPosition);
            vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            gl_Position = p.xyww;
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vDir;
          ${SKY}
          float h1(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
          void main(){
            vec3 d = normalize(vDir);
            vec3 col = skyColor(d);
            vec3 cell = floor(d * 380.0);
            float st = step(0.9965, h1(cell)) * smoothstep(0.32, 0.8, d.y);
            col += vec3(0.9, 0.9, 1.0) * st * 0.55;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    []
  );
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ camera }) => ref.current?.position.copy(camera.position));
  return (
    <mesh ref={ref} material={mat} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[500, 48, 24]} />
    </mesh>
  );
}

const WORLEY = /* glsl */ `
  vec2 hash2(vec2 p){
    p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
    return fract(sin(p) * 43758.5453);
  }
  // Rounded dome per cell → cauliflower cumulus when octaves are stacked.
  float puff(vec2 p){
    vec2 i = floor(p), f = fract(p);
    float acc = 0.0;
    for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++){
      vec2 g = vec2(float(x), float(y));
      vec2 o = hash2(i + g);
      vec2 r = g + 0.1 + o * 0.8 - f;
      float rad = 0.55 + 0.35 * o.x; // varied dome sizes
      float d = dot(r, r) / (rad * rad);
      acc = max(acc, sqrt(max(0.0, 1.0 - d))); // hemispherical cap, union of domes
    }
    return acc;
  }
`;

/**
 * Cumulus sea: a height field built from stacked Worley domes, shaded from
 * its own gradient (sun-lit tops, violet valleys, silver rims) and fogged into
 * the dusk horizon. It reads as volumetric from both the hero angle and the
 * overhead view without ray-marching cost.
 */
function cloudFloorMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uSun: { value: SUN_DIR } },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorld;
      ${NOISE}
      ${WORLEY}
      ${SKY}
      float coverage(vec2 w){
        vec2 q = vec2(fbm4(w * 0.018 + vec2(0.0, uTime * 0.002)), fbm4(w * 0.018 + vec2(5.2, 1.3)));
        return 0.6 + 0.4 * smoothstep(0.2, 0.52, fbm4(w * 0.022 + q * 1.6));
      }
      vec2 warpOf(vec2 w){ return vec2(fbm4(w * 0.05), fbm4(w * 0.05 + 9.1)) * 6.0; }
      // Coverage and warp are broad (20–55 unit wavelengths), so one evaluation
      // per pixel is shared by every height sample below, which sit < 3 units apart.
      float heightAt(vec2 w, float c, vec2 warp){
        vec2 ww = w + warp;
        float h = puff(ww * 0.075) * 0.46 + puff(ww * 0.16 + 3.1) * 0.32 + puff(ww * 0.36 + 7.7) * 0.2;
        h -= (fbm(ww * 0.7) - 0.45) * 0.22;
        return smoothstep(0.18, 0.95, c * (0.25 + h));
      }
      // Broad shape only (no fine puffs or erosion): for the parallax lift and
      // the self-shadow probe, where fine detail is not visible.
      float heightLo(vec2 w, float c, vec2 warp){
        vec2 ww = w + warp;
        float h = puff(ww * 0.075) * 0.46 + puff(ww * 0.16 + 3.1) * 0.32 + 0.1;
        return smoothstep(0.18, 0.95, c * (0.25 + h));
      }
      void main(){
        vec2 w = vWorld.xz + vec2(uTime * 0.55, 0.0);
        vec3 view = normalize(vWorld - cameraPosition);
        float dist = length(vWorld.xz - cameraPosition.xz);
        float c = coverage(w);
        vec2 warp = warpOf(w);
        // Cheap parallax: lift the sample toward the viewer by the dome height.
        float h0 = heightLo(w, c, warp);
        w -= view.xz / max(-view.y, 0.2) * h0 * 0.9;
        float h = heightAt(w, c, warp);
        // Surface gradient from screen-space derivatives of the one full sample
        // (was two extra full height evaluations per pixel).
        vec2 dwx = dFdx(w), dwy = dFdy(w);
        float dhx = dFdx(h), dhy = dFdy(h);
        float det = dwx.x * dwy.y - dwx.y * dwy.x;
        vec2 grad = abs(det) > 1e-7 ? vec2(dhx * dwy.y - dhy * dwx.y, dhy * dwx.x - dhx * dwy.x) / det : vec2(0.0);
        grad *= 1.0 - smoothstep(70.0, 200.0, dist);
        grad = clamp(grad, -1.2, 1.2);
        vec3 n = normalize(vec3(-grad.x * 4.0, 1.0, -grad.y * 4.0));
        vec3 L = normalize(vec3(uSun.x, 0.3, uSun.z));
        float diff = clamp(dot(n, L) * 0.75 + 0.3, 0.0, 1.0);
        float shadow = clamp(1.0 - (heightLo(w + L.xz * 2.2, c, warp) - h) * 3.2, 0.25, 1.0);
        float rim = pow(1.0 - clamp(dot(n, -view), 0.0, 1.0), 3.0) * clamp(dot(view.xz, normalize(uSun.xz)) * 0.5 + 0.5, 0.0, 1.0);

        vec3 valley = vec3(0.10, 0.09, 0.20);
        vec3 shade = vec3(0.36, 0.30, 0.50);
        vec3 lit = vec3(1.0, 0.68, 0.6);
        vec3 gold = vec3(1.0, 0.80, 0.62);
        vec3 col = mix(valley, shade, smoothstep(0.05, 0.55, h));
        col = mix(col, lit, diff * shadow * smoothstep(0.15, 0.9, h));
        col = mix(col, gold, pow(diff * shadow, 4.0) * smoothstep(0.5, 1.0, h) * 0.55);
        col += rim * vec3(1.0, 0.72, 0.6) * 0.35 * smoothstep(0.2, 0.7, h);

        float fog = smoothstep(40.0, 230.0, dist);
        vec3 horizon = skyColor(vec3(view.x, -0.004, view.z));
        col = mix(col, horizon * 0.94, fog);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Billboarded cumulus puffs between the sea and the aircraft. They stream
 * past at flight speed and give real parallax as the camera moves.
 */
const PUFFS = 34;
function puffMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uSun: { value: SUN_DIR } },
    vertexShader: /* glsl */ `
      attribute vec4 aPuff; // xyz centre, w size
      attribute float aSeed;
      varying vec2 vUv;
      varying float vSeed;
      varying float vDist;
      varying vec3 vCentre;
      void main(){
        vUv = uv;
        vSeed = aSeed;
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 p = aPuff.xyz + (right * position.x * 1.5 + up * position.y * 0.8) * aPuff.w;
        vCentre = aPuff.xyz;
        vDist = length(aPuff.xyz - cameraPosition);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun;
      varying vec2 vUv;
      varying float vSeed;
      varying float vDist;
      varying vec3 vCentre;
      ${NOISE}
      void main(){
        vec2 p = vUv - 0.5;
        float n = fbm(vUv * 3.2 + vSeed * 17.0);
        float r = length(p * vec2(1.0, 1.35)) + (n - 0.5) * 0.32;
        float a = 1.0 - smoothstep(0.18, 0.46, r);
        a *= smoothstep(0.0, 0.18, vUv.y + n * 0.1);
        // Lit from above and from the sun side.
        float top = smoothstep(0.25, 0.85, vUv.y + (n - 0.5) * 0.4);
        vec3 col = mix(vec3(0.30, 0.26, 0.45), vec3(0.98, 0.68, 0.60), top);
        col = mix(col, vec3(1.0, 0.82, 0.66), pow(top, 3.0) * 0.4);
        float fade = smoothstep(4.0, 14.0, vDist) * (1.0 - smoothstep(70.0, 120.0, vDist));
        gl_FragColor = vec4(col, a * fade * 0.55);
      }
    `,
  });
}

export function CloudSea() {
  const floor = useMemo(() => cloudFloorMaterial(), []);
  const puffs = useMemo(() => puffMaterial(), []);
  const floorRef = useRef<THREE.Mesh>(null);
  const puffRef = useRef<THREE.Mesh>(null);
  const puffGeo = useMemo(() => {
    const g = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    g.index = quad.index;
    g.setAttribute("position", quad.getAttribute("position"));
    g.setAttribute("uv", quad.getAttribute("uv"));
    const data = new Float32Array(PUFFS * 4);
    const seeds = new Float32Array(PUFFS);
    const rnd = mulberry(7);
    for (let i = 0; i < PUFFS; i++) {
      data[i * 4] = rnd() * 120 - 60;
      data[i * 4 + 1] = -6.4 + rnd() * 2.6;
      data[i * 4 + 2] = rnd() * 90 - 50;
      data[i * 4 + 3] = 4 + rnd() * 6;
      seeds[i] = rnd();
    }
    g.setAttribute("aPuff", new THREE.InstancedBufferAttribute(data, 4));
    g.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 1));
    g.instanceCount = PUFFS;
    return g;
  }, []);
  const base = useMemo(() => Float32Array.from(puffGeo.getAttribute("aPuff").array as Float32Array), [puffGeo]);

  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime;
    const fm = floorRef.current?.material as THREE.ShaderMaterial | undefined;
    if (fm) fm.uniforms.uTime.value = t;
    floorRef.current?.position.set(camera.position.x, -7, camera.position.z);
    // Stream puffs backwards (plane flies +X) and wrap them around the camera.
    const geo = puffRef.current?.geometry;
    if (!geo) return;
    const attr = geo.getAttribute("aPuff") as THREE.InstancedBufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < PUFFS; i++) {
      const span = 120;
      const x = base[i * 4] - t * 1.4 - camera.position.x;
      arr[i * 4] = camera.position.x + ((((x + span / 2) % span) + span) % span) - span / 2;
      const zs = 100;
      const z = base[i * 4 + 2] - camera.position.z;
      arr[i * 4 + 2] = camera.position.z + ((((z + zs / 2) % zs) + zs) % zs) - zs / 2;
    }
    attr.needsUpdate = true;
  });
  return (
    <>
      <mesh ref={floorRef} material={floor} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-5}>
        <planeGeometry args={[700, 700, 1, 1]} />
      </mesh>
      <mesh ref={puffRef} geometry={puffGeo} material={puffs} frustumCulled={false} renderOrder={1} />
    </>
  );
}

function mulberry(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Soft silhouette cast on the cloud sea, offset away from the low sun. */
export function PlaneShadow() {
  const tex = useMemo(() => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const g = c.getContext("2d")!;
    const s = 512 / 22; // 22 world units across
    g.translate(256, 256);
    g.filter = "blur(10px)";
    g.fillStyle = "rgba(10,8,30,1)";
    // fuselage (x → canvas x, z → canvas y)
    g.beginPath();
    g.ellipse(0, 0, 6.5 * s, 0.75 * s, 0, 0, Math.PI * 2);
    g.fill();
    const poly = (pts: number[][]) => {
      g.beginPath();
      pts.forEach(([x, z], i) => (i ? g.lineTo(x * s, z * s) : g.moveTo(x * s, z * s)));
      g.closePath();
      g.fill();
    };
    // wings (matches Airliner's MAIN planform)
    poly([[1.25, 0], [0, 2.3], [-3.6, 7.1], [-3.95, 7.1], [-1.55, 2.3], [-1.5, 0], [-1.55, -2.3], [-3.95, -7.1], [-3.6, -7.1], [0, -2.3]]);
    // tailplane
    poly([[-4.35, 0], [-6.13, 2.55], [-6.63, 2.55], [-5.8, 0], [-6.63, -2.55], [-6.13, -2.55]]);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  if (!tex) return null;
  return (
    <mesh position={[3.2, -6.95, 2.4]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-4}>
      <planeGeometry args={[22, 22]} />
      <meshBasicMaterial map={tex} transparent opacity={0.5} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}
