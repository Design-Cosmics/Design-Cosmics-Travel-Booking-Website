"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mulberry, type CabinMaterials, type MatKey } from "./materials";

/* ------------------------------------------------------------------ */
/* Instanced "kits": a piece of furniture described as rounded parts,  */
/* stamped out once per placement with one InstancedMesh per part.     */
/* ------------------------------------------------------------------ */

type V3 = [number, number, number];

export type Part = {
  /** Box size (w, h, d). For cylinders w = diameter, for spheres w = diameter (h/d stretch). */
  size: V3;
  at: V3;
  rot?: V3;
  /** Corner radius for rounded boxes. */
  r?: number;
  mat: MatKey;
  shape?: "box" | "cyl" | "sphere";
  /** Parts attached to the reclining back follow the placement's tilt. */
  back?: boolean;
};

export type Kit = { parts: Part[]; /** pivot (y, z) the back reclines about */ pivot?: [number, number] };

export type Placement = { x: number; z: number; y?: number; ry?: number; mirror?: boolean; tilt?: number };

const _m = new THREE.Matrix4();
const _a = new THREE.Matrix4();
const _e = new THREE.Euler();

function partMatrix(kit: Kit, part: Part, p: Placement, out: THREE.Matrix4) {
  const s = p.mirror ? -1 : 1;
  out.makeTranslation(p.x, p.y ?? 0, p.z);
  if (p.ry) out.multiply(_a.makeRotationY(p.ry));
  if (part.back && p.tilt && kit.pivot) {
    const [py, pz] = kit.pivot;
    out.multiply(_a.makeTranslation(0, py, pz));
    out.multiply(_a.makeRotationX(p.tilt));
    out.multiply(_a.makeTranslation(0, -py, -pz));
  }
  out.multiply(_a.makeTranslation(part.at[0] * s, part.at[1], part.at[2]));
  if (part.rot) {
    _e.set(part.rot[0], part.rot[1] * s, part.rot[2] * s);
    out.multiply(_a.makeRotationFromEuler(_e));
  }
  return out;
}

function partGeometry(part: Part) {
  const [w, h, d] = part.size;
  if (part.shape === "cyl") return new THREE.CylinderGeometry(w / 2, w / 2, h, 20);
  if (part.shape === "sphere") {
    const g = new THREE.SphereGeometry(w / 2, 20, 14);
    g.scale(1, h / w, d / w);
    return g;
  }
  const r = Math.min(part.r ?? 0.02, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
  return new RoundedBoxGeometry(w, h, d, 3, Math.max(r, 0.002));
}

function PartInstances({ kit, part, placements, mats }: { kit: Kit; part: Part; placements: Placement[]; mats: CabinMaterials }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geom = useMemo(() => partGeometry(part), [part]);
  useEffect(() => () => geom.dispose(), [geom]);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    placements.forEach((p, i) => mesh.setMatrixAt(i, partMatrix(kit, part, p, _m)));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [kit, part, placements]);
  if (!placements.length) return null;
  return <instancedMesh ref={ref} args={[geom, mats[part.mat], placements.length]} frustumCulled={false} />;
}

export function KitInstances({ kit, placements, mats }: { kit: Kit; placements: Placement[]; mats: CabinMaterials }) {
  return (
    <group>
      {kit.parts.map((part, i) => (
        <PartInstances key={i + ":" + placements.length} kit={kit} part={part} placements={placements} mats={mats} />
      ))}
    </group>
  );
}

/** One-off rounded box (non-instanced). */
export function RBox({
  size,
  r = 0.02,
  mat,
  mats,
  ...rest
}: { size: V3; r?: number; mat: MatKey; mats: CabinMaterials } & Omit<React.ComponentProps<"mesh">, "args">) {
  // keyed by value: JSX passes a fresh size array on every render
  const key = size.join(",");
  const geom = useMemo(() => partGeometry({ size: key.split(",").map(Number) as V3, r, at: [0, 0, 0], mat }), [key, r, mat]);
  useEffect(() => () => geom.dispose(), [geom]);
  return <mesh geometry={geom} material={mats[mat]} {...rest} />;
}

/* ------------------------------------------------------------------ */
/* Fuselage shell                                                      */
/* ------------------------------------------------------------------ */

export type ShellSpec = {
  /** Fuselage section: circle centre height and radius. */
  cy: number;
  R: number;
  /** Highest point of the sidewall before the bins / dome take over. */
  wallTop: number;
  /** z range of the cabin (front is negative). */
  zBack: number;
  zFront: number;
  win: { y: number; hw: number; hh: number; r: number; pitch: number; offset: number };
  /** Overhead bins: inner/outer x and bottom/top y; mirrored. Optional centre bins. */
  bins?: { x0: number; x1: number; y0: number; y1: number; centre?: { hw: number; y0: number; y1: number } };
  ceilingY?: number;
  aisles: number[];
  /** Sunset outside port (left), night outside starboard (right). */
  night?: boolean;
  seed: number;
};

/** Sweep a 2D (x, y) profile along z into a wall surface. */
function sweep(profile: [number, number][], z0: number, z1: number, segs: number) {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const n = profile.length;
  for (let j = 0; j <= segs; j++) {
    const z = z0 + ((z1 - z0) * j) / segs;
    for (let i = 0; i < n; i++) {
      pos.push(profile[i][0], profile[i][1], z);
      uv.push(z, profile[i][1]);
    }
  }
  for (let j = 0; j < segs; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i;
      const b = a + n;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function roundedRect(path: THREE.Path, hw: number, hh: number, r: number) {
  path.moveTo(-hw + r, -hh);
  path.lineTo(hw - r, -hh);
  path.quadraticCurveTo(hw, -hh, hw, -hh + r);
  path.lineTo(hw, hh - r);
  path.quadraticCurveTo(hw, hh, hw - r, hh);
  path.lineTo(-hw + r, hh);
  path.quadraticCurveTo(-hw, hh, -hw, hh - r);
  path.lineTo(-hw, -hh + r);
  path.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return path;
}

export function windowZs(s: ShellSpec) {
  const out: number[] = [];
  for (let z = s.zBack - 0.6 - s.win.offset; z > s.zFront + 0.4; z -= s.win.pitch) out.push(z);
  return out;
}

const SKY_VERT = /* glsl */ `
varying vec3 vPos;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  vPos = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const NOISE = /* glsl */ `
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<5;i++){ s+=a*vn(p); p*=2.03; a*=0.5; } return s; }
`;

/** Window sky: a gradient + cloud sea seen through the windows. */
const WINDOW_SKY_FRAG = /* glsl */ `
uniform float uTime; uniform float uNight; uniform float uHorizon;
varying vec3 vPos;
${NOISE}
void main(){
  float y = vPos.y - uHorizon;
  float z = vPos.z;
  vec3 col;
  // sky
  vec3 top = mix(vec3(0.20,0.16,0.36), vec3(0.04,0.05,0.13), uNight);
  vec3 mid = mix(vec3(0.86,0.45,0.38), vec3(0.22,0.17,0.36), uNight);
  vec3 hor = mix(vec3(1.0,0.74,0.46), vec3(0.55,0.33,0.40), uNight);
  float t = clamp(y/1.6, 0.0, 1.0);
  col = mix(hor, mid, smoothstep(0.0, 0.25, t));
  col = mix(col, top, smoothstep(0.2, 1.0, t));
  // sun glow on the sunset side
  float g = exp(-pow((z + 4.0)*0.18, 2.0)) * exp(-max(y,0.0)*3.0);
  col += vec3(1.0,0.55,0.25) * g * 0.8 * (1.0 - uNight);
  // stars on the night side
  vec2 sp = vec2(z, y) * 22.0;
  float st = step(0.985, h21(floor(sp))) * smoothstep(0.1, 0.6, y) * uNight;
  col += st * (0.5 + 0.5*sin(uTime*2.0 + h21(floor(sp))*20.0));
  // cloud sea below the horizon
  if (y < 0.0) {
    float d = 1.0 / max(-y, 0.03);
    vec2 cp = vec2((z + uTime*0.6) * 0.35, d * 0.9);
    float c = fbm(cp * 1.4);
    vec3 lit = mix(vec3(1.0,0.66,0.48), vec3(0.32,0.28,0.48), uNight);
    vec3 sh = mix(vec3(0.42,0.27,0.40), vec3(0.08,0.08,0.18), uNight);
    vec3 cc = mix(sh, lit, smoothstep(0.35, 0.8, c));
    col = mix(cc, hor, exp(-(-y)*6.0) * 0.8);
  }
  gl_FragColor = vec4(col, 1.0);
}`;

export function WindowSky({ x, zc, length, night }: { x: number; zc: number; length: number; night: boolean }) {
  const ref = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uNight: { value: night ? 1 : 0 }, uHorizon: { value: 1.0 } }), [night]);
  useFrame((_, dt) => {
    if (ref.current) ref.current.uniforms.uTime.value += dt;
  });
  return (
    <mesh position={[x, 1.2, zc]} rotation-y={x > 0 ? -Math.PI / 2 : Math.PI / 2}>
      <planeGeometry args={[length, 7]} />
      <shaderMaterial ref={ref} vertexShader={SKY_VERT} fragmentShader={WINDOW_SKY_FRAG} uniforms={uniforms} />
    </mesh>
  );
}

/** Star sphere with a Milky Way band, for the Observatory dome. */
const STAR_FRAG = /* glsl */ `
uniform float uTime;
varying vec3 vPos;
${NOISE}
void main(){
  vec3 d = normalize(vPos - cameraPosition);
  float el = d.y;
  vec3 col = mix(vec3(0.10,0.08,0.18), vec3(0.015,0.02,0.06), smoothstep(-0.05, 0.6, el));
  col += vec3(0.55,0.28,0.32) * exp(-max(el,0.0)*9.0) * 0.5;
  // milky way band
  vec3 axis = normalize(vec3(0.5, 0.2, 0.84));
  float band = 1.0 - abs(dot(d, axis));
  vec2 bp = vec2(atan(d.z, d.x), d.y) * 3.0;
  float neb = fbm(bp * 2.0 + 3.0);
  float dust = fbm(bp * 5.0 - 7.0);
  float mw = pow(band, 10.0) * (0.5 + neb) * (1.0 - 0.7*smoothstep(0.45, 0.7, dust));
  col += vec3(0.62,0.58,0.78) * mw * 0.55;
  // stars
  vec2 uv = vec2(atan(d.z, d.x) * 60.0, asin(clamp(d.y,-1.0,1.0)) * 60.0);
  vec2 cell = floor(uv);
  float h = h21(cell);
  vec2 f = fract(uv) - 0.5 - (vec2(h21(cell+3.1), h21(cell+7.7)) - 0.5) * 0.6;
  float s = step(0.93 - mw*0.08, h) * smoothstep(0.12, 0.0, length(f));
  float tw = 0.65 + 0.35*sin(uTime*1.7 + h*40.0);
  col += s * tw * mix(vec3(0.8,0.85,1.0), vec3(1.0,0.85,0.7), h21(cell+1.0)) * 1.2;
  gl_FragColor = vec4(col, 1.0);
}`;

export function StarSphere({ radius = 40 }: { radius?: number }) {
  const ref = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(() => ({ uTime: { value: 0 } }), []);
  useFrame((_, dt) => {
    if (ref.current) ref.current.uniforms.uTime.value += dt;
  });
  return (
    <mesh>
      <sphereGeometry args={[radius, 48, 24]} />
      <shaderMaterial ref={ref} side={THREE.BackSide} vertexShader={SKY_VERT} fragmentShader={STAR_FRAG} uniforms={uniforms} depthWrite={false} />
    </mesh>
  );
}

/** Ivory sidewall with oval window cut-outs (discarded in the shader). */
function useWallMaterial(spec: ShellSpec) {
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: "#ede4d6", roughness: 0.6, side: THREE.DoubleSide });
    const { win } = spec;
    const u = {
      uWin: { value: new THREE.Vector4(win.pitch, spec.zBack - 0.6 - win.offset, win.y, win.r) },
      uHalf: { value: new THREE.Vector2(win.hw, win.hh) },
      uRange: { value: new THREE.Vector2(spec.zBack - 0.3, spec.zFront + 0.4) },
    };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWallPos;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWallPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
varying vec3 vWallPos; uniform vec4 uWin; uniform vec2 uHalf; uniform vec2 uRange;
float sdRB(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q,0.0)) + min(max(q.x,q.y),0.0) - r; }`
        )
        .replace(
          "#include <clipping_planes_fragment>",
          `#include <clipping_planes_fragment>
{
  float dz = mod(uWin.y - vWallPos.z + 0.5*uWin.x, uWin.x) - 0.5*uWin.x;
  vec2 q = vec2(dz, vWallPos.y - uWin.z);
  float sd = sdRB(q, uHalf + 0.012, uWin.w);
  if (vWallPos.z < uRange.x && vWallPos.z > uRange.y && sd < 0.0) discard;
}`
        );
    };
    m.customProgramCacheKey = () => "duskline-wall";
    return m;
  }, [spec]);
  useEffect(() => () => mat.dispose(), [mat]);
  return mat;
}

export function Shell({ spec, mats }: { spec: ShellSpec; mats: CabinMaterials }) {
  const { cy, R, wallTop, zBack, zFront, win } = spec;
  const length = zBack - zFront;
  const zc = (zBack + zFront) / 2;
  const wallMat = useWallMaterial(spec);

  const walls = useMemo(() => {
    const a0 = Math.asin((0 - cy) / R);
    const a1 = Math.asin((wallTop - cy) / R);
    const prof: [number, number][] = [];
    const N = 22;
    for (let i = 0; i <= N; i++) {
      const a = a0 + ((a1 - a0) * i) / N;
      prof.push([Math.cos(a) * R, cy + Math.sin(a) * R]);
    }
    const right = sweep(prof, zBack + 0.5, zFront - 0.5, Math.ceil(length * 2));
    const left = sweep(
      prof.map(([x, y]) => [-x, y] as [number, number]).reverse(),
      zBack + 0.5,
      zFront - 0.5,
      Math.ceil(length * 2)
    );
    return { left, right };
  }, [cy, R, wallTop, zBack, zFront, length]);
  useEffect(() => () => (walls.left.dispose(), walls.right.dispose()), [walls]);

  const bezel = useMemo(() => {
    const s = roundedRect(new THREE.Shape(), win.hw + 0.07, win.hh + 0.08, win.r + 0.07) as THREE.Shape;
    s.holes.push(roundedRect(new THREE.Path(), win.hw, win.hh, win.r));
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 3, curveSegments: 10 });
    return g;
  }, [win.hw, win.hh, win.r]);
  useEffect(() => () => bezel.dispose(), [bezel]);

  const wx = Math.sqrt(R * R - (win.y - cy) ** 2);
  const zs = useMemo(() => windowZs(spec), [spec]);
  const bezels = useMemo<Placement[]>(
    () => zs.flatMap((z) => [
      { x: wx - 0.02, z, y: win.y, ry: -Math.PI / 2 },
      { x: -wx + 0.02, z, y: win.y, ry: Math.PI / 2 },
    ]),
    [zs, wx, win.y]
  );
  const bezelRef = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = bezelRef.current;
    if (!m) return;
    bezels.forEach((p, i) => {
      _m.makeTranslation(p.x, p.y ?? 0, p.z).multiply(_a.makeRotationY(p.ry ?? 0));
      m.setMatrixAt(i, _m);
    });
    m.instanceMatrix.needsUpdate = true;
  }, [bezels]);

  // window blinds, some half-drawn
  const blinds = useMemo(() => {
    const r = mulberry(spec.seed);
    return zs.flatMap((z) =>
      [1, -1].map((side) => {
        const f = r() < 0.3 ? 0.25 + r() * 0.45 : 0;
        const yb = win.y + win.hh - f * 2 * win.hh;
        return { x: side * (wx + 0.08), z, y: yb + 0.45, ry: side > 0 ? -Math.PI / 2 : Math.PI / 2 };
      })
    );
  }, [zs, wx, win.y, win.hh, spec.seed]);
  const blindRef = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = blindRef.current;
    if (!m) return;
    blinds.forEach((p, i) => {
      _m.makeTranslation(p.x, p.y, p.z).multiply(_a.makeRotationY(p.ry));
      m.setMatrixAt(i, _m);
    });
    m.instanceMatrix.needsUpdate = true;
  }, [blinds]);

  // path lights along each aisle edge
  const dots = useMemo(() => {
    const out: Placement[] = [];
    for (const ax of spec.aisles) {
      for (let z = zBack - 0.2; z > zFront; z -= 0.75) {
        out.push({ x: ax - 0.27, z }, { x: ax + 0.27, z });
      }
    }
    return out;
  }, [spec.aisles, zBack, zFront]);
  const dotKit = useMemo<Kit>(() => ({ parts: [{ size: [0.035, 0.012, 0.09], r: 0.005, at: [0, 0.006, 0], mat: "pathLight" }] }), []);

  const binKit = useMemo<Kit | null>(() => {
    if (!spec.bins) return null;
    const b = spec.bins;
    const w = b.x1 - b.x0;
    const h = b.y1 - b.y0;
    return {
      parts: [
        { size: [w, h, 1.56], r: 0.06, at: [b.x0 + w / 2, b.y0 + h / 2, 0], rot: [0, 0, -0.06], mat: "ivory" },
        { size: [0.02, 0.05, 0.5], r: 0.008, at: [b.x0 - 0.002, b.y0 + h * 0.55, 0], mat: "brass" },
      ],
    };
  }, [spec.bins]);
  const centreBinKit = useMemo<Kit | null>(() => {
    const c = spec.bins?.centre;
    if (!c) return null;
    return { parts: [{ size: [c.hw * 2, c.y1 - c.y0, 1.56], r: 0.07, at: [0, (c.y0 + c.y1) / 2, 0], mat: "ivory" }] };
  }, [spec.bins]);
  const binPlacements = useMemo(() => {
    const right: Placement[] = [];
    const left: Placement[] = [];
    const centre: Placement[] = [];
    for (let z = zBack - 0.8; z > zFront + 0.6; z -= 1.6) {
      right.push({ x: 0, z });
      left.push({ x: 0, z, mirror: true });
      centre.push({ x: 0, z });
    }
    return { sides: [...right, ...left], centre };
  }, [zBack, zFront]);

  return (
    <group>
      <mesh geometry={walls.right} material={wallMat} />
      <mesh geometry={walls.left} material={wallMat} />
      <instancedMesh ref={bezelRef} args={[bezel, mats.ivory, bezels.length]} frustumCulled={false} />
      <instancedMesh ref={blindRef} args={[undefined, mats.blind, blinds.length]} frustumCulled={false}>
        <planeGeometry args={[win.hw * 2 + 0.3, 0.9]} />
      </instancedMesh>
      {!spec.night && (
        <>
          <WindowSky x={wx + 0.9} zc={zc} length={length + 30} night />
          <WindowSky x={-wx - 0.9} zc={zc} length={length + 30} night={false} />
        </>
      )}

      {/* carpet */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, zc]} material={mats.carpet}>
        <planeGeometry args={[R * 2, length + 1]} />
      </mesh>
      {/* gold aisle runners */}
      {spec.aisles.map((ax) => (
        <group key={ax}>
          <mesh position={[ax - 0.27, 0.004, zc]} rotation-x={-Math.PI / 2} material={mats.brass}>
            <planeGeometry args={[0.012, length]} />
          </mesh>
          <mesh position={[ax + 0.27, 0.004, zc]} rotation-x={-Math.PI / 2} material={mats.brass}>
            <planeGeometry args={[0.012, length]} />
          </mesh>
        </group>
      ))}
      <KitInstances kit={dotKit} placements={dots} mats={mats} />

      {spec.ceilingY != null && (
        <mesh rotation-x={Math.PI / 2} position={[0, spec.ceilingY, zc]} material={mats.ivoryMatte}>
          <planeGeometry args={[R * 2, length + 1]} />
        </mesh>
      )}
      {binKit && spec.bins && (
        <>
          <KitInstances kit={binKit} placements={binPlacements.sides} mats={mats} />
          {/* warm LED coves: above the bins (washing the ceiling) and beneath (washing the seats) */}
          {[1, -1].map((s) => (
            <group key={s}>
              <mesh position={[s * (spec.bins!.x0 + 0.04), spec.bins!.y1 + 0.015, zc]} material={mats.led}>
                <boxGeometry args={[0.03, 0.012, length - 1]} />
              </mesh>
              <mesh position={[s * (spec.bins!.x0 + 0.06), spec.bins!.y0 - 0.006, zc]} material={mats.led}>
                <boxGeometry args={[0.02, 0.008, length - 1]} />
              </mesh>
            </group>
          ))}
        </>
      )}
      {centreBinKit && spec.bins?.centre && (
        <>
          <KitInstances kit={centreBinKit} placements={binPlacements.centre} mats={mats} />
          {[1, -1].map((s) => (
            <mesh key={s} position={[s * (spec.bins!.centre!.hw - 0.04), spec.bins!.centre!.y1 + 0.015, zc]} material={mats.led}>
              <boxGeometry args={[0.03, 0.012, length - 1]} />
            </mesh>
          ))}
        </>
      )}

      {/* bulkheads */}
      <Bulkhead z={zFront - 0.45} R={R} h={spec.ceilingY != null ? 3.2 : wallTop} mats={mats} facing={1} />
      <Bulkhead z={zBack + 0.45} R={R} h={spec.ceilingY != null ? 3.2 : wallTop} mats={mats} facing={-1} />
    </group>
  );
}

function Bulkhead({ z, R, h, mats, facing }: { z: number; R: number; h: number; mats: CabinMaterials; facing: 1 | -1 }) {
  const ph = Math.min(1.2, h * 0.55);
  return (
    <group position={[0, 0, z]} rotation-y={facing > 0 ? 0 : Math.PI}>
      <mesh position={[0, h / 2, 0]} material={mats.ivory}>
        <planeGeometry args={[R * 2, h]} />
      </mesh>
      <RBox size={[1.7, ph, 0.04]} r={0.015} mat="walnut" mats={mats} position={[0, 1.35, 0.03]} />
      <RBox size={[0.9, 0.012, 0.012]} mat="brass" mats={mats} position={[0, 1.6, 0.06]} />
      <mesh position={[0, 1.35, 0.055]}>
        <planeGeometry args={[0.5, 0.05]} />
        <meshBasicMaterial color={new THREE.Color("#ffcf96").multiplyScalar(1.6)} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Brass rib along an ellipse arc (for the dome). */
export function Rib({ points, radius = 0.018, mats }: { points: THREE.Vector3[]; radius?: number; mats: CabinMaterials }) {
  const geom = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 64, radius, 8, false), [points, radius]);
  useEffect(() => () => geom.dispose(), [geom]);
  return <mesh geometry={geom} material={mats.brass} />;
}
