"use client";

import { useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { useAdaptiveDpr } from "@/lib/quality";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { mulberry32 } from "@/mock/seats";

/**
 * The Observatory lounge: the camera sits low in a leather-and-brass lounge,
 * looking up and out through a ribbed glass dome at a slowly turning sky.
 *
 *   sky      · Milky Way band with dust lanes, horizon airglow, shooting stars
 *   stars    · magnitude + colour-temperature distribution, gentle twinkle
 *   dome     · brushed-brass ribs (metal PBR) + fresnel glass sheen
 *   lounge   · chaise, low table with a candle, brass telescope — rim-lit
 *   motes    · warm dust drifting in the lamplight near the lens
 *
 * Every mood change is damped per-frame so presets cross-fade smoothly.
 */

export type Mood = "golden" | "candle" | "star";

type MoodSpec = {
  lamp: string;
  lampI: number;
  back: string;
  backI: number;
  hemi: number;
  hemiSky: string;
  tint: string;
  starVis: number;
  horizon: string;
  horizonI: number;
  dust: string;
  dustI: number;
  env: number;
  exposure: number;
  flicker: number;
};

const MOODS: Record<Mood, MoodSpec> = {
  golden: {
    lamp: "#ffb46e", lampI: 4.2, back: "#ff9554", backI: 5, hemi: 0.3, hemiSky: "#a0705a",
    tint: "#ffb070", starVis: 0.78, horizon: "#d9774f", horizonI: 0.9, dust: "#ffc890", dustI: 0.9,
    env: 0.6, exposure: 1.05, flicker: 0.04,
  },
  candle: {
    lamp: "#ff8a3a", lampI: 4.2, back: "#ff6f2a", backI: 4, hemi: 0.16, hemiSky: "#6a3a3a",
    tint: "#ff8f45", starVis: 0.82, horizon: "#7a3450", horizonI: 0.65, dust: "#ffae6a", dustI: 0.8,
    env: 0.45, exposure: 1.05, flicker: 0.22,
  },
  star: {
    lamp: "#a9b6ff", lampI: 1.1, back: "#7d86ff", backI: 2.4, hemi: 0.2, hemiSky: "#3b3f7a",
    tint: "#97a3ff", starVis: 1.0, horizon: "#3a2e72", horizonI: 0.55, dust: "#c8d0ff", dustI: 0.35,
    env: 0.3, exposure: 1.0, flicker: 0.0,
  },
};

const DOME_R = 9;
const BAND_AXIS = new THREE.Vector3(0.42, 0.62, 0.66).normalize();

const NOISE3 = /* glsl */ `
  float hash3(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float noise3(vec3 x){
    vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
    return mix(mix(mix(hash3(i), hash3(i+vec3(1,0,0)), f.x), mix(hash3(i+vec3(0,1,0)), hash3(i+vec3(1,1,0)), f.x), f.y),
               mix(mix(hash3(i+vec3(0,0,1)), hash3(i+vec3(1,0,1)), f.x), mix(hash3(i+vec3(0,1,1)), hash3(i+vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm3(vec3 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ v += a*noise3(p); p *= 2.03; a *= 0.5; } return v; }
`;

/** Kelvin → linear-ish RGB (Tanner Helland approximation). */
function kelvin(k: number) {
  const t = k / 100;
  const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const c = (v: number) => Math.min(Math.max(v, 0), 255) / 255;
  return [c(r), c(g), c(b)];
}

/* ------------------------------------------------------------------ */
/* Sky: Milky Way, airglow, meteors                                    */
/* ------------------------------------------------------------------ */

function Sky({ meteorRef }: { meteorRef: RefObject<THREE.Mesh | null> }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uVis: { value: 1 },
          uHorizon: { value: new THREE.Color("#3a2e72") },
          uHorizonI: { value: 0.6 },
          uAxis: { value: BAND_AXIS.clone() },
          uMS: { value: new THREE.Vector3(1, 0, 0) },
          uME: { value: new THREE.Vector3(0, 1, 0) },
          uMT: { value: -1 },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir; varying vec3 vWorld;
          void main(){
            vDir = normalize(position);
            vWorld = normalize((modelMatrix * vec4(position, 0.0)).xyz);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vDir; varying vec3 vWorld;
          uniform float uVis; uniform vec3 uHorizon; uniform float uHorizonI; uniform vec3 uAxis;
          uniform vec3 uMS; uniform vec3 uME; uniform float uMT;
          ${NOISE3}
          void main(){
            vec3 d = normalize(vDir);
            float off = dot(d, uAxis);
            float band = exp(-off*off*18.0);
            float coreBand = exp(-off*off*70.0);
            vec3 coreDir = normalize(vec3(-0.35, 0.72, -0.6));
            float core = pow(max(dot(d, coreDir), 0.0), 7.0);
            float clouds = fbm3(d*3.4 + 1.7);
            float fine = fbm3(d*14.0);
            // Dust lanes: dark, filamentary rift hugging the band centre.
            float rift = smoothstep(0.42, 0.68, fbm3(d*6.5 + vec3(3.1, 0.4, 1.2)));
            float lane = coreBand * rift * 0.85;
            float glow = band * (0.35 + 0.9*clouds) * (0.7 + 0.5*fine);
            glow *= 1.0 - lane;
            vec3 purple = vec3(0.30, 0.24, 0.50);
            vec3 blue = vec3(0.42, 0.50, 0.78);
            vec3 warm = vec3(1.0, 0.80, 0.60);
            vec3 tint = mix(purple, blue, smoothstep(0.4, 0.7, clouds));
            tint = mix(tint, warm, clamp(core*1.8 + coreBand*0.25, 0.0, 1.0));
            vec3 col = vec3(0.010, 0.014, 0.042);
            col += tint * glow * (0.5 + core*1.6) * uVis;
            // Unresolved star grain inside the band.
            float grains = step(0.982, hash3(floor(d*820.0))) * band * (1.0 - lane);
            col += vec3(1.0, 0.93, 0.86) * grains * 0.5 * uVis;
            // Airglow / last light at the horizon, in world space so it never turns.
            float h = vWorld.y;
            float airglow = exp(-max(h + 0.02, 0.0)*7.0);
            col += uHorizon * airglow * uHorizonI * 0.75;
            col += vec3(0.08, 0.16, 0.12) * exp(-abs(h - 0.12)*22.0) * 0.12 * uVis;

            // Meteor along a great-circle arc from uMS toward uME.
            if (uMT >= 0.0) {
              vec3 N = normalize(cross(uMS, uME));
              vec3 T = normalize(cross(N, uMS));
              float total = acos(clamp(dot(uMS, uME), -1.0, 1.0));
              float a = atan(dot(d, T), dot(d, uMS));
              float head = uMT * total;
              float tail = 0.22;
              float dist = abs(dot(d, N));
              float along = smoothstep(head - tail, head, a) * step(a, head) * step(0.0, a);
              float fade = sin(uMT * 3.14159);
              float m = exp(-dist*dist*2.2e5) * along * fade;
              m += exp(-(dist*dist + pow(a - head, 2.0))*6e4) * fade * 0.8;
              col += vec3(1.0, 0.95, 0.85) * m * 1.6 * uVis;
            }
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    []
  );
  return (
    <mesh ref={meteorRef} material={mat}>
      <sphereGeometry args={[90, 64, 32]} />
    </mesh>
  );
}

function Stars({ count, starRef }: { count: number; starRef: RefObject<THREE.Points | null> }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uPixel: { value: 1 }, uVis: { value: 1 }, uMotion: { value: 1 } },
        vertexShader: /* glsl */ `
          attribute float aSize; attribute float aPhase; attribute vec3 aColor; attribute float aBright;
          uniform float uTime; uniform float uPixel; uniform float uVis; uniform float uMotion;
          varying vec3 vColor; varying float vA;
          void main(){
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vec3 w = normalize((modelMatrix * vec4(position, 0.0)).xyz);
            // Scintillation grows toward the horizon (more air in the way).
            float air = 0.25 + 0.75 * (1.0 - smoothstep(0.0, 0.6, w.y));
            float tw = 1.0 - uMotion * air * 0.4 * (0.5 + 0.5*sin(uTime*(1.2 + aPhase*3.1) + aPhase*61.0));
            // Faint stars vanish first as the cabin brightens.
            float vis = smoothstep(1.0 - uVis, 1.0 - uVis + 0.35, aBright);
            vA = tw * vis * (0.35 + aBright*0.9);
            vColor = aColor;
            gl_PointSize = aSize * uPixel * (0.85 + 0.15*tw);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vColor; varying float vA;
          void main(){
            vec2 c = gl_PointCoord - 0.5;
            float r = length(c);
            float core = exp(-r*r*60.0);
            float halo = exp(-r*r*12.0) * 0.35;
            float a = (core + halo) * vA;
            if (a < 0.004) discard;
            gl_FragColor = vec4(vColor * a, a);
          }
        `,
      }),
    []
  );
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const phase = new Float32Array(count);
    const bright = new Float32Array(count);
    const color = new Float32Array(count * 3);
    const rand = mulberry32(7);
    // Basis for the galactic plane, so a third of the stars crowd the band.
    const ax = BAND_AXIS;
    const e1 = new THREE.Vector3(0, 1, 0).cross(ax).normalize();
    const e2 = ax.clone().cross(e1).normalize();
    const v = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      if (rand() < 0.35) {
        const th = rand() * Math.PI * 2;
        const g1 = (rand() + rand() + rand() - 1.5) * 0.18;
        v.copy(e1).multiplyScalar(Math.cos(th)).addScaledVector(e2, Math.sin(th)).addScaledVector(ax, g1).normalize();
      } else {
        const u = rand() * 2 - 1;
        const th = rand() * Math.PI * 2;
        const r = Math.sqrt(1 - u * u);
        v.set(r * Math.cos(th), u, r * Math.sin(th));
      }
      pos.set([v.x * 70, v.y * 70, v.z * 70], i * 3);
      // Magnitude: steep power law — many faint, a handful of beacons.
      const m = Math.pow(rand(), 7);
      bright[i] = Math.min(1, 0.1 + m * 1.4 + rand() * 0.15);
      size[i] = 1.4 + m * 9 + rand() * 0.8;
      phase[i] = rand();
      // Colour temperature: mostly sun-like, some hot blue, some cool orange.
      const p = rand();
      const k = p < 0.12 ? 3200 + rand() * 900 : p < 0.3 ? 4300 + rand() * 1100 : p < 0.82 ? 5600 + rand() * 1800 : 8500 + rand() * 9000;
      const [r, gg, b] = kelvin(k);
      color.set([r, gg, b], i * 3);
    }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    g.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
    g.setAttribute("aBright", new THREE.BufferAttribute(bright, 1));
    g.setAttribute("aColor", new THREE.BufferAttribute(color, 3));
    return g;
  }, [count]);
  return <points ref={starRef} geometry={geo} material={mat} frustumCulled={false} />;
}

/* ------------------------------------------------------------------ */
/* Dome: brass ribs + glass                                            */
/* ------------------------------------------------------------------ */

function Dome({ glassRef, lite }: { glassRef: RefObject<THREE.Mesh | null>; lite: boolean }) {
  const { meridians, rings } = useMemo(() => {
    const n = 16;
    const meridians: THREE.TubeGeometry[] = [];
    for (let i = 0; i < n; i++) {
      const phi = (i / n) * Math.PI * 2;
      const pts: THREE.Vector3[] = [];
      for (let j = 0; j <= 24; j++) {
        // Stop short of the zenith; ribs land on the oculus ring.
        const lat = (j / 24) * (Math.PI / 2 - 0.13);
        const r = DOME_R * Math.cos(lat);
        pts.push(new THREE.Vector3(r * Math.cos(phi), DOME_R * Math.sin(lat), r * Math.sin(phi)));
      }
      meridians.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, i % 2 ? 0.045 : 0.075, lite ? 6 : 10, false));
    }
    const rings = [0.38, 0.78, 1.14, Math.PI / 2 - 0.13].map((lat, i) => ({
      y: DOME_R * Math.sin(lat),
      r: DOME_R * Math.cos(lat),
      t: i === 3 ? 0.1 : 0.05,
    }));
    return { meridians, rings };
  }, [lite]);

  const brass = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#b98a4c", metalness: 1, roughness: 0.3, envMapIntensity: 1.2 }),
    []
  );

  const glass = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTint: { value: new THREE.Color("#ffb070") }, uI: { value: 1 }, uLamp: { value: new THREE.Vector3(0.4, 0.5, -1.4) } },
        vertexShader: /* glsl */ `
          varying vec3 vN; varying vec3 vP;
          void main(){
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vP = wp.xyz; vN = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vN; varying vec3 vP;
          uniform vec3 uTint; uniform float uI; uniform vec3 uLamp;
          void main(){
            vec3 v = normalize(cameraPosition - vP);
            vec3 n = -normalize(vN);
            float ndv = abs(dot(n, v));
            float fres = pow(1.0 - ndv, 3.0);
            // Reflection of the warm lamp and the cabin's glow on the inside of the glass.
            vec3 r = reflect(-v, n);
            vec3 toLamp = normalize(uLamp - vP);
            float spec = pow(max(dot(r, toLamp), 0.0), 40.0);
            float low = 1.0 - smoothstep(0.0, 4.5, vP.y);
            // Soft streaks — the faint wipe marks of polished glass.
            float streak = 0.5 + 0.5*sin(vP.x*1.3 + vP.y*2.1 + sin(vP.z*0.7)*2.0);
            streak = pow(streak, 12.0);
            vec3 col = uTint * (0.006 + fres*0.09 + low*0.035 + streak*0.015) + uTint * spec * 0.5;
            gl_FragColor = vec4(col * uI, 1.0);
          }
        `,
      }),
    []
  );

  return (
    <group>
      {meridians.map((g, i) => (
        <mesh key={i} geometry={g} material={brass} />
      ))}
      {rings.map((r, i) => (
        <mesh key={i} position={[0, r.y, 0]} rotation-x={Math.PI / 2} material={brass}>
          <torusGeometry args={[r.r, r.t, lite ? 6 : 10, 128]} />
        </mesh>
      ))}
      {/* base ring where the glass meets the parapet */}
      <mesh position={[0, 0.62, 0]} rotation-x={Math.PI / 2} material={brass}>
        <torusGeometry args={[DOME_R - 0.02, 0.09, 8, 160]} />
      </mesh>
      <mesh ref={glassRef} material={glass}>
        <sphereGeometry args={[DOME_R - 0.05, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Lounge silhouettes                                                  */
/* ------------------------------------------------------------------ */

function Lounge({ flameRef }: { flameRef: RefObject<THREE.Mesh | null> }) {
  const mats = useMemo(
    () => ({
      leather: new THREE.MeshStandardMaterial({ color: "#3a1a0e", roughness: 0.42, metalness: 0 }),
      wood: new THREE.MeshStandardMaterial({ color: "#1d100a", roughness: 0.35, metalness: 0 }),
      brass: new THREE.MeshStandardMaterial({ color: "#c09050", metalness: 1, roughness: 0.25 }),
      floor: new THREE.MeshStandardMaterial({ color: "#120b09", roughness: 0.5, metalness: 0.1 }),
      parapet: new THREE.MeshStandardMaterial({ color: "#160c08", roughness: 0.6, side: THREE.DoubleSide }),
      flame: new THREE.MeshBasicMaterial({ color: "#ffcf8a", toneMapped: false }),
    }),
    []
  );
  // Telescope tripod legs
  const legs = [0, 1, 2].map((i) => {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    return { x: Math.cos(a) * 0.32, z: Math.sin(a) * 0.32, a };
  });
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} material={mats.floor}>
        <circleGeometry args={[DOME_R, 64]} />
      </mesh>
      <mesh position={[0, 0.3, 0]} material={mats.parapet}>
        <cylinderGeometry args={[DOME_R, DOME_R, 0.6, 96, 1, true]} />
      </mesh>

      {/* Chaise longue, facing the horizon */}
      <group position={[-2.3, 0, -1.4]} rotation-y={0.55}>
        <mesh position={[0, 0.32, 0]} material={mats.leather}>
          <boxGeometry args={[1.9, 0.18, 0.72]} />
        </mesh>
        <mesh position={[0.95, 0.62, 0]} rotation-z={0.75} material={mats.leather}>
          <boxGeometry args={[0.9, 0.16, 0.72]} />
        </mesh>
        <mesh position={[-0.9, 0.42, 0]} rotation-x={Math.PI / 2} material={mats.leather}>
          <cylinderGeometry args={[0.1, 0.1, 0.72, 16]} />
        </mesh>
        {[-0.8, 0.8].map((x) =>
          [-0.3, 0.3].map((z) => (
            <mesh key={`${x}${z}`} position={[x, 0.12, z]} material={mats.brass}>
              <cylinderGeometry args={[0.025, 0.02, 0.24, 8]} />
            </mesh>
          ))
        )}
      </group>

      {/* Low table with a candle */}
      <group position={[-0.35, 0, -1.9]}>
        <mesh position={[0, 0.42, 0]} material={mats.wood}>
          <cylinderGeometry args={[0.5, 0.5, 0.05, 48]} />
        </mesh>
        <mesh position={[0, 0.445, 0]} material={mats.brass}>
          <torusGeometry args={[0.5, 0.012, 6, 64]} />
        </mesh>
        <mesh position={[0, 0.2, 0]} material={mats.brass}>
          <cylinderGeometry args={[0.04, 0.12, 0.4, 16]} />
        </mesh>
        <mesh position={[0.12, 0.5, 0.05]} material={mats.brass}>
          <cylinderGeometry args={[0.05, 0.06, 0.1, 16]} />
        </mesh>
        <mesh ref={flameRef} position={[0.12, 0.58, 0.05]} material={mats.flame}>
          <sphereGeometry args={[0.022, 12, 8]} />
        </mesh>
      </group>

      {/* Brass telescope on a tripod, aimed at the band */}
      <group position={[2.1, 0, -1.6]} rotation-y={-0.5}>
        {legs.map((l, i) => (
          <mesh key={i} position={[l.x * 0.5, 0.55, l.z * 0.5]} rotation={[Math.sin(l.a) * 0.3, 0, -Math.cos(l.a) * 0.3]} material={mats.wood}>
            <cylinderGeometry args={[0.018, 0.022, 1.15, 8]} />
          </mesh>
        ))}
        <group position={[0, 1.12, 0]} rotation-z={0.7}>
          <mesh material={mats.brass}>
            <cylinderGeometry args={[0.07, 0.09, 1.5, 24]} />
          </mesh>
          <mesh position={[0, 0.78, 0]} material={mats.brass}>
            <cylinderGeometry args={[0.1, 0.1, 0.08, 24]} />
          </mesh>
          <mesh position={[0, -0.8, 0]} material={mats.wood}>
            <cylinderGeometry args={[0.03, 0.04, 0.16, 12]} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Dust motes                                                          */
/* ------------------------------------------------------------------ */

function Motes({ count, motesRef }: { count: number; motesRef: RefObject<THREE.Points | null> }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uPixel: { value: 1 },
          uColor: { value: new THREE.Color("#ffc890") },
          uI: { value: 1 },
          uMotion: { value: 1 },
        },
        vertexShader: /* glsl */ `
          attribute float aSeed;
          uniform float uTime; uniform float uPixel; uniform float uMotion;
          varying float vA;
          void main(){
            float t = uTime * uMotion;
            vec3 p = position;
            p.x += sin(t*0.13 + aSeed*20.0)*0.25 + sin(t*0.37 + aSeed*7.0)*0.06;
            p.z += cos(t*0.11 + aSeed*13.0)*0.25;
            p.y = mod(p.y + t*0.025*(0.4 + aSeed) - 0.2, 3.0) + 0.2;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            float depth = -mv.z;
            vA = smoothstep(0.2, 0.9, depth) * (1.0 - smoothstep(4.0, 7.0, depth));
            vA *= 0.5 + 0.5*sin(t*0.8 + aSeed*30.0);
            gl_PointSize = uPixel * (1.5 + aSeed*3.0) * (3.0 / max(depth, 0.3));
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor; uniform float uI; varying float vA;
          void main(){
            float r = length(gl_PointCoord - 0.5);
            float a = smoothstep(0.5, 0.0, r) * vA * uI * 0.55;
            gl_FragColor = vec4(uColor * a, a);
          }
        `,
      }),
    []
  );
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    const rand = mulberry32(23);
    for (let i = 0; i < count; i++) {
      pos.set([(rand() - 0.5) * 6, 0.2 + rand() * 3, 3.4 - rand() * 6], i * 3);
      seed[i] = rand();
    }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    return g;
  }, [count]);
  return <points ref={motesRef} geometry={geo} material={mat} frustumCulled={false} />;
}

/* ------------------------------------------------------------------ */
/* Director: lights, mood blending, camera, meteors                    */
/* ------------------------------------------------------------------ */

type Props = { mood: Mood; dimmer: number; focus: boolean; reducedMotion: boolean; lite: boolean };

function Director({ mood, dimmer, focus, reducedMotion, lite }: Props) {
  const skyGroup = useRef<THREE.Group>(null);
  const skyRef = useRef<THREE.Mesh>(null);
  const starRef = useRef<THREE.Points>(null);
  const glassRef = useRef<THREE.Mesh>(null);
  const motesRef = useRef<THREE.Points>(null);
  const flameRef = useRef<THREE.Mesh>(null);
  const lamp = useRef<THREE.PointLight>(null);
  const back = useRef<THREE.PointLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  // Mutable per-frame state lives in a ref so blending survives re-renders.
  const live = useRef({
    init: false,
    lampC: new THREE.Color(),
    backC: new THREE.Color(),
    hemiC: new THREE.Color(),
    tint: new THREE.Color(),
    horizon: new THREE.Color(),
    dust: new THREE.Color(),
    tmp: new THREE.Color(),
    lampI: 0,
    backI: 0,
    hemiI: 0,
    starVis: 1,
    horizonI: 0.6,
    dustI: 1,
    env: 0.5,
    exposure: 1,
    flicker: 0,
    look: new THREE.Vector3(0, 3.2, -6),
    lookT: new THREE.Vector3(),
    pos: new THREE.Vector3(0, 1.25, 3.4),
    posT: new THREE.Vector3(),
    meteorT: -1,
    nextMeteor: 6,
    rand: mulberry32(99),
  });

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const L = live.current;
    const spec = MOODS[mood];
    const d = THREE.MathUtils.clamp(dimmer, 0.1, 1);
    const t = state.clock.elapsedTime;
    const k = L.init ? 1 - Math.exp(-dt * 1.6) : 1;
    L.init = true;

    // --- blend mood targets
    L.lampC.lerp(L.tmp.set(spec.lamp), k);
    L.backC.lerp(L.tmp.set(spec.back), k);
    L.hemiC.lerp(L.tmp.set(spec.hemiSky), k);
    L.tint.lerp(L.tmp.set(spec.tint), k);
    L.horizon.lerp(L.tmp.set(spec.horizon), k);
    L.dust.lerp(L.tmp.set(spec.dust), k);
    const mix = (a: number, b: number) => a + (b - a) * k;
    L.lampI = mix(L.lampI, spec.lampI * d);
    L.backI = mix(L.backI, spec.backI * d);
    L.hemiI = mix(L.hemiI, spec.hemi * d);
    L.starVis = mix(L.starVis, Math.min(1, spec.starVis + (1 - d) * 0.4));
    L.horizonI = mix(L.horizonI, spec.horizonI * (0.5 + 0.5 * d));
    L.dustI = mix(L.dustI, spec.dustI * d);
    L.env = mix(L.env, spec.env * d);
    L.exposure = mix(L.exposure, spec.exposure);
    L.flicker = mix(L.flicker, spec.flicker);

    const motion = reducedMotion ? 0 : 1;
    const flick = 1 - L.flicker * motion * (0.5 + 0.5 * Math.sin(t * 7.3) * Math.sin(t * 3.1 + 1.3));

    if (lamp.current) {
      lamp.current.color.copy(L.lampC);
      lamp.current.intensity = L.lampI * flick;
    }
    if (back.current) {
      back.current.color.copy(L.backC);
      back.current.intensity = L.backI;
    }
    if (hemi.current) {
      hemi.current.color.copy(L.hemiC);
      hemi.current.intensity = L.hemiI;
    }
    if (flameRef.current) {
      const fm = flameRef.current.material as THREE.MeshBasicMaterial;
      fm.color.copy(L.lampC).multiplyScalar(0.6 + 1.2 * Math.min(1, L.lampI / 4) * flick);
    }
    state.scene.environmentIntensity = L.env;
    state.gl.toneMappingExposure = L.exposure;

    const sky = skyRef.current?.material as THREE.ShaderMaterial | undefined;
    if (sky) {
      sky.uniforms.uVis.value = L.starVis;
      sky.uniforms.uHorizon.value.copy(L.horizon);
      sky.uniforms.uHorizonI.value = L.horizonI;
    }
    const stars = starRef.current?.material as THREE.ShaderMaterial | undefined;
    if (stars) {
      stars.uniforms.uTime.value = t;
      stars.uniforms.uPixel.value = state.gl.getPixelRatio();
      stars.uniforms.uVis.value = L.starVis;
      stars.uniforms.uMotion.value = motion;
    }
    const glass = glassRef.current?.material as THREE.ShaderMaterial | undefined;
    if (glass) {
      glass.uniforms.uTint.value.copy(L.tint);
      glass.uniforms.uI.value = 0.5 + 0.7 * d;
    }
    const motes = motesRef.current?.material as THREE.ShaderMaterial | undefined;
    if (motes) {
      motes.uniforms.uTime.value = t;
      motes.uniforms.uPixel.value = state.gl.getPixelRatio();
      motes.uniforms.uColor.value.copy(L.dust);
      motes.uniforms.uI.value = L.dustI;
      motes.uniforms.uMotion.value = motion;
    }

    // --- very slow sky rotation around a tilted pole
    if (skyGroup.current && motion) skyGroup.current.rotation.y += dt * 0.004;

    // --- meteors (only when the stars are out)
    if (sky) {
      if (L.meteorT >= 0) {
        L.meteorT += dt / 1.1;
        if (L.meteorT > 1) L.meteorT = -1;
      } else if (motion && t > L.nextMeteor && L.starVis > 0.6) {
        const r = L.rand;
        const a = r() * Math.PI * 2;
        const el = 0.5 + r() * 0.6;
        const s = new THREE.Vector3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
        const a2 = a + (r() - 0.5) * 0.6;
        const el2 = el - 0.25 - r() * 0.2;
        const e = new THREE.Vector3(Math.cos(a2) * Math.cos(el2), Math.sin(el2), Math.sin(a2) * Math.cos(el2));
        // into the sky group's local frame
        if (skyGroup.current) {
          const inv = skyGroup.current.quaternion.clone().invert();
          s.applyQuaternion(inv);
          e.applyQuaternion(inv);
        }
        sky.uniforms.uMS.value.copy(s);
        sky.uniforms.uME.value.copy(e);
        L.meteorT = 0;
        L.nextMeteor = t + 7 + r() * 10;
      }
      sky.uniforms.uMT.value = L.meteorT;
    }

    // --- camera: slow drift + pointer parallax, tilt up in dome focus
    const px = motion ? state.pointer.x : 0;
    const py = motion ? state.pointer.y : 0;
    const drift = motion ? t : 0;
    L.posT.set(
      Math.sin(drift * 0.045) * 0.35 + px * 0.3,
      (focus ? 1.0 : 1.25) + Math.sin(drift * 0.07) * 0.06 + py * 0.12,
      (focus ? 2.2 : 3.4) + Math.cos(drift * 0.03) * 0.2
    );
    L.lookT.set(
      Math.sin(drift * 0.025) * 1.2 + px * 0.9,
      (focus ? 8.5 : 3.0) + py * 0.6,
      focus ? -3.5 : -6
    );
    const ck = reducedMotion ? 1 - Math.exp(-dt * 6) : 1 - Math.exp(-dt * 0.9);
    L.pos.lerp(L.posT, ck);
    L.look.lerp(L.lookT, ck);
    state.camera.position.copy(L.pos);
    state.camera.lookAt(L.look);
  });

  return (
    <>
      <group rotation={[0.45, 0, 0.12]}>
        <group ref={skyGroup}>
          <Sky meteorRef={skyRef} />
          <Stars count={lite ? 2600 : 6000} starRef={starRef} />
        </group>
      </group>

      <hemisphereLight ref={hemi} groundColor="#140a06" />
      <pointLight ref={lamp} position={[-0.23, 0.75, -1.85]} decay={1.4} distance={0} />
      <pointLight ref={back} position={[0.3, 1.2, -5.2]} decay={1.2} distance={0} />
      <Environment resolution={lite ? 64 : 128} frames={1}>
        <Lightformer form="ring" intensity={3} color="#ffb070" position={[-0.3, 0.8, -2]} scale={1.2} />
        <Lightformer form="rect" intensity={1.2} color="#ff9a5c" position={[0, 0.5, -8]} scale={[16, 1.5, 1]} />
        <Lightformer form="rect" intensity={0.6} color="#6a63c0" position={[0, 8, 0]} rotation-x={Math.PI / 2} scale={[10, 10, 1]} />
        <Lightformer form="rect" intensity={0.8} color="#ffd6a8" position={[6, 1, 3]} rotation-y={-Math.PI / 2} scale={[8, 1, 1]} />
      </Environment>

      <Dome glassRef={glassRef} lite={lite} />
      <Lounge flameRef={flameRef} />
      <Motes count={lite ? 140 : 420} motesRef={motesRef} />
    </>
  );
}

export default function StarfieldScene({
  active,
  mood = "golden",
  dimmer = 0.8,
  focus = false,
  reducedMotion = false,
  lite = false,
}: { active: boolean } & Partial<Props>) {
  const { dpr, monitor } = useAdaptiveDpr(true);
  return (
    <Canvas
      frameloop={active ? "always" : "never"}
      dpr={dpr}
      camera={{ fov: lite ? 72 : 58, near: 0.05, far: 200, position: [0, 1.25, 3.4] }}
      gl={{ antialias: !lite, powerPreference: "high-performance", toneMapping: THREE.ACESFilmicToneMapping }}
    >
      {monitor}
      <color attach="background" args={["#030510"]} />
      <Director mood={mood} dimmer={dimmer} focus={focus} reducedMotion={reducedMotion} lite={lite} />
    </Canvas>
  );
}
