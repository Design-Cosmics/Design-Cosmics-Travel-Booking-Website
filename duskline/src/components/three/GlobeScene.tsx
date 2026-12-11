"use client";

import * as THREE from "three";
import { useAdaptiveDpr } from "@/lib/quality";
import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { Billboard, Html, OrbitControls, useTexture } from "@react-three/drei";
import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { AIRPORTS, getAirport, type Airport } from "@/mock/airports";

/* ------------------------------------------------------------------ */
/* Geometry helpers                                                   */
/* ------------------------------------------------------------------ */

const DEG = Math.PI / 180;

/** lat/lon → point on a sphere, matching three's SphereGeometry UV layout. */
export function latLonToVec3(lat: number, lon: number, r = 1, out = new THREE.Vector3()) {
  const phi = (lon + 180) * DEG;
  const cl = Math.cos(lat * DEG);
  return out.set(-Math.cos(phi) * cl * r, Math.sin(lat * DEG) * r, Math.sin(phi) * cl * r);
}

const airportVec = (a: Airport, r = 1) => latLonToVec3(a.lat, a.lon, r);

/** Great-circle arc lifted off the surface; higher for longer hops. */
function arcCurve(a: Airport, b: Airport) {
  const va = airportVec(a);
  const vb = airportVec(b);
  const angle = va.angleTo(vb);
  const lift = 0.04 + (angle / Math.PI) * 0.32;
  const pts: THREE.Vector3[] = [];
  const N = 64;
  const sinA = Math.sin(angle);
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    // slerp
    const wa = Math.sin((1 - t) * angle) / sinA;
    const wb = Math.sin(t * angle) / sinA;
    const p = new THREE.Vector3().addScaledVector(va, wa).addScaledVector(vb, wb);
    p.setLength(1.004 + lift * Math.sin(Math.PI * t));
    pts.push(p);
  }
  return new THREE.CatmullRomCurve3(pts);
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

/* ------------------------------------------------------------------ */
/* Shaders                                                            */
/* ------------------------------------------------------------------ */

const earthVert = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vPosW = w.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const earthFrag = /* glsl */ `
  uniform sampler2D uDay;
  uniform sampler2D uNight;
  uniform vec3 uSun;
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vPosW;

  void main() {
    vec3 N = normalize(vNormalW);
    vec3 V = normalize(cameraPosition - vPosW);
    vec3 L = normalize(uSun);
    float d = dot(N, L);

    vec3 day = texture2D(uDay, vUv).rgb;
    vec3 night = texture2D(uNight, vUv).rgb;

    // Day side: lit, gently graded toward the evening palette.
    float dayAmt = smoothstep(-0.10, 0.24, d);
    vec3 dayCol = day * (0.10 + 1.05 * max(d, 0.0));
    dayCol = mix(dayCol, dayCol * vec3(1.08, 0.94, 0.86), 0.35);

    // Night side: warm city lights, slightly boosted, over a faint moonlit base.
    float lum = dot(night, vec3(0.299, 0.587, 0.114));
    float city = smoothstep(0.16, 0.55, lum);
    vec3 lights = city * vec3(1.0, 0.70, 0.40) * 2.4 + night * vec3(0.16, 0.16, 0.24);
    vec3 nightCol = lights * (1.0 - smoothstep(-0.05, 0.18, d));

    vec3 col = dayCol * dayAmt + nightCol;

    // Ocean glint (ocean mask from the Blue Marble colour itself).
    float ocean = smoothstep(0.04, 0.16, day.b - max(day.r, day.g));
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 70.0) * ocean * dayAmt;
    col += spec * vec3(1.0, 0.78, 0.55) * 0.9;

    // The dusk band — brand colours along the terminator.
    float band = exp(-pow(d / 0.13, 2.0));
    vec3 duskViolet = vec3(0.47, 0.38, 0.62);
    vec3 ember = vec3(0.95, 0.50, 0.30);
    vec3 bandCol = mix(duskViolet, ember, smoothstep(-0.10, 0.10, d));
    col = mix(col, col * 1.2 + bandCol * 0.22, band);
    col += bandCol * band * 0.16;

    // Fresnel rim on the surface, blue on the day side, violet at night.
    float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    vec3 rim = mix(vec3(0.42, 0.33, 0.80), vec3(0.40, 0.62, 1.0), smoothstep(-0.3, 0.5, d));
    col += rim * fres * (0.25 + 0.6 * smoothstep(-0.5, 0.4, d));

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

const atmoVert = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vNormalV;
  void main() {
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vNormalV = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const atmoFrag = /* glsl */ `
  uniform vec3 uSun;
  varying vec3 vNormalW;
  varying vec3 vNormalV;
  void main() {
    // Back faces: z goes from ~-0.45 (earth limb) to 0 (outer edge).
    float k = clamp(-vNormalV.z / 0.45, 0.0, 1.0);
    float glow = pow(k, 2.2);
    float s = dot(normalize(vNormalW), normalize(uSun));
    vec3 col = mix(vec3(0.46, 0.34, 0.86), vec3(0.36, 0.60, 1.0), smoothstep(-0.3, 0.6, s));
    col = mix(col, vec3(0.98, 0.58, 0.40), exp(-pow(s / 0.18, 2.0)) * 0.55);
    float a = glow * (0.35 + 0.75 * smoothstep(-0.7, 0.3, s));
    gl_FragColor = vec4(col * a, a);
    #include <colorspace_fragment>
  }
`;

const markerVert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const markerFrag = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  uniform float uHot;
  uniform float uFacing;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float core = smoothstep(0.16, 0.06, r);
    float glow = exp(-r * r * 10.0) * (0.45 + 0.5 * uHot);
    float ph = fract(uTime * 0.45 + uSeed);
    float rr = 0.15 + ph * 0.8;
    float ring = smoothstep(0.05, 0.0, abs(r - rr)) * (1.0 - ph) * (0.55 + 0.45 * uHot);
    float vis = smoothstep(0.2, 0.34, uFacing);
    float a = (core + glow + ring) * vis;
    gl_FragColor = vec4(uColor * a, a);
    #include <colorspace_fragment>
  }
`;

const arcVert = markerVert;

const arcFrag = /* glsl */ `
  uniform float uTime;
  uniform float uDraw;
  uniform float uHot;
  uniform float uSpeed;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    float t = vUv.x;
    if (t > uDraw) discard;
    float ends = smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.95, t);
    float head = pow(fract(t * 1.5 - uTime * uSpeed), 9.0);
    float a = (0.16 + 0.2 * uHot + head * (0.55 + 0.6 * uHot)) * ends;
    // a soft bright tip while drawing in
    a += smoothstep(uDraw - 0.04, uDraw, t) * step(uDraw, 0.999) * 0.6;
    gl_FragColor = vec4(uColor * a, a);
    #include <colorspace_fragment>
  }
`;

const C = {
  champagne: new THREE.Color("#d6b58a"),
  ember: new THREE.Color("#ec8a5e"),
  ivory: new THREE.Color("#f4efe8"),
  arc: new THREE.Color("#b9a6d8"),
};

/* ------------------------------------------------------------------ */
/* Scene pieces                                                       */
/* ------------------------------------------------------------------ */

// Sun direction fixed in *view* space so the terminator always crosses the
// visible disc: every city that turns to face you arrives at its golden hour.
const SUN_VIEW = new THREE.Vector3(0.95, 0.32, 0.12).normalize();
const sunWorld = new THREE.Vector3();

function Earth({ segments }: { segments: number }) {
  const earth = useRef<THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>>(null);
  const atmo = useRef<THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>>(null);
  const [day, night] = useTexture(["/textures/earth-day.jpg", "/textures/earth-night.jpg"], (tex) => {
    for (const t of tex) {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
    }
  });
  const earthUniforms = useMemo(
    () => ({ uDay: { value: day }, uNight: { value: night }, uSun: { value: new THREE.Vector3(1, 0, 0) } }),
    [day, night]
  );
  const atmoUniforms = useMemo(() => ({ uSun: { value: new THREE.Vector3(1, 0, 0) } }), []);

  useFrame((state) => {
    sunWorld.copy(SUN_VIEW).applyQuaternion(state.camera.quaternion);
    earth.current?.material.uniforms.uSun.value.copy(sunWorld);
    atmo.current?.material.uniforms.uSun.value.copy(sunWorld);
  });

  return (
    <>
      <mesh ref={earth}>
        <sphereGeometry args={[1, segments, Math.round(segments * 0.66)]} />
        <shaderMaterial vertexShader={earthVert} fragmentShader={earthFrag} uniforms={earthUniforms} />
      </mesh>
      <mesh ref={atmo} scale={1.12}>
        <sphereGeometry args={[1, 64, 48]} />
        <shaderMaterial
          vertexShader={atmoVert}
          fragmentShader={atmoFrag}
          uniforms={atmoUniforms}
          side={THREE.BackSide}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </>
  );
}

function Stars({ count }: { count: number }) {
  const positions = useMemo(() => {
    const rnd = mulberry(23);
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const u = rnd() * 2 - 1;
      const th = rnd() * Math.PI * 2;
      const r = 40 + rnd() * 30;
      const s = Math.sqrt(1 - u * u);
      arr[i * 3] = s * Math.cos(th) * r;
      arr[i * 3 + 1] = u * r;
      arr[i * 3 + 2] = s * Math.sin(th) * r;
    }
    return arr;
  }, [count]);
  return (
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.14} sizeAttenuation color="#e8e2f4" transparent opacity={0.55} depthWrite={false} />
    </points>
  );
}

const camDir = new THREE.Vector3();
const mPos = new THREE.Vector3();

function Marker({
  airport,
  kind,
  hovered,
  reduced,
  onHover,
  onSelect,
}: {
  airport: Airport;
  kind: "origin" | "selected" | "idle";
  hovered: boolean;
  reduced: boolean;
  onHover: (code: string | null) => void;
  onSelect: (code: string) => void;
}) {
  const mesh = useRef<THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>>(null);
  const label = useRef<HTMLDivElement>(null);
  const facing = useRef(1);
  const pos = useMemo(() => airportVec(airport, 1.01), [airport]);
  const seed = useMemo(() => mulberry(airport.code.charCodeAt(0) * 31 + airport.code.charCodeAt(2))(), [airport]);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSeed: { value: seed },
      uHot: { value: 0 },
      uFacing: { value: 1 },
      uColor: { value: C.champagne.clone() },
    }),
    [seed]
  );
  const color = kind === "selected" ? C.ember : kind === "origin" ? C.ivory : C.champagne;
  const hot = kind === "selected" || hovered ? 1 : kind === "origin" ? 0.5 : 0;

  useFrame((state, dt) => {
    const m = mesh.current;
    if (!m) return;
    camDir.copy(state.camera.position).normalize();
    mPos.copy(pos).normalize();
    const f = camDir.dot(mPos);
    facing.current = f;
    const u = m.material.uniforms;
    u.uTime.value = reduced ? 0.3 : state.clock.elapsedTime;
    u.uFacing.value = f;
    u.uHot.value += (hot - u.uHot.value) * Math.min(1, dt * 6);
    u.uColor.value.lerp(color, Math.min(1, dt * 5));
    const s = 1 + u.uHot.value * 0.45;
    m.scale.setScalar(s);
    if (label.current) label.current.style.opacity = String(Math.max(0, Math.min(1, (f - 0.3) * 6)));
  });

  const showLabel = hovered || kind === "selected";

  return (
    <Billboard position={pos}>
      <mesh
        ref={mesh}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => {
          if (facing.current < 0.3) return;
          e.stopPropagation();
          onHover(airport.code);
        }}
        onPointerOut={() => onHover(null)}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          if (facing.current < 0.3 || kind === "origin") return;
          e.stopPropagation();
          onSelect(airport.code);
        }}
      >
        <planeGeometry args={[0.11, 0.11]} />
        <shaderMaterial
          vertexShader={markerVert}
          fragmentShader={markerFrag}
          uniforms={uniforms}
          transparent
          depthWrite={false}
          depthTest={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      {/* Always mounted: drei's Html creates its own root, and mounting/unmounting
          it on hover races React's render. Visibility is toggled instead. */}
      {(
        <Html center zIndexRange={[20, 0]} style={{ pointerEvents: "none", opacity: showLabel ? 1 : 0, transition: "opacity 0.2s" }}>
          <div
            ref={label}
            className="translate-y-[-22px] whitespace-nowrap rounded-full border border-ivory/15 bg-ink/70 px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-[0.22em] text-ivory backdrop-blur-md transition-opacity"
          >
            {kind === "origin" ? "From · " : ""}
            {airport.city}
          </div>
        </Html>
      )}
    </Billboard>
  );
}

function Arc({
  curve,
  hot,
  delay,
  reduced,
}: {
  curve: THREE.CatmullRomCurve3;
  hot: boolean;
  delay: number;
  reduced: boolean;
}) {
  const mesh = useRef<THREE.Mesh<THREE.TubeGeometry, THREE.ShaderMaterial>>(null);
  const born = useRef<number | null>(null);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uDraw: { value: 0 },
      uHot: { value: 0 },
      uSpeed: { value: 0.22 },
      uColor: { value: C.arc.clone() },
    }),
    []
  );
  useFrame((state, dt) => {
    const m = mesh.current;
    if (!m) return;
    const t = state.clock.elapsedTime;
    if (born.current === null) born.current = t;
    const u = m.material.uniforms;
    const age = t - born.current - delay;
    u.uDraw.value = reduced ? 1 : Math.min(1, Math.max(0, age / 1.4)) ** 0.7;
    u.uTime.value = reduced ? t * 0.3 : t;
    u.uHot.value += ((hot ? 1 : 0) - u.uHot.value) * Math.min(1, dt * 4);
    u.uColor.value.lerp(hot ? C.ember : C.arc, Math.min(1, dt * 4));
  });
  return (
    <mesh ref={mesh} renderOrder={2}>
      <tubeGeometry args={[curve, 96, hot ? 0.0052 : 0.0028, 5, false]} />
      <shaderMaterial
        vertexShader={arcVert}
        fragmentShader={arcFrag}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  );
}

const TRAIL = 9;

/** A tiny comet — the Duskline flight — gliding along the selected arc. */
function Comet({ curve, reduced }: { curve: THREE.CatmullRomCurve3; reduced: boolean }) {
  const group = useRef<THREE.Group>(null);
  const start = useRef<number | null>(null);
  useFrame((state) => {
    const g = group.current;
    if (!g) return;
    const now = state.clock.elapsedTime;
    if (start.current === null) start.current = now;
    const t = reduced ? 0.55 : ((now - start.current) * 0.11) % 1;
    g.children.forEach((child, i) => {
      const tt = Math.max(0, t - i * 0.012);
      curve.getPointAt(tt, child.position);
      const fade = (1 - i / TRAIL) * Math.min(1, t * 8) * Math.min(1, (1 - t) * 10);
      child.scale.setScalar((i === 0 ? 1 : 0.75 - i * 0.05) * Math.max(fade, 0.001));
    });
  });
  return (
    <group ref={group}>
      {Array.from({ length: TRAIL }, (_, i) => (
        <mesh key={i} renderOrder={3}>
          <sphereGeometry args={[i === 0 ? 0.012 : 0.008, 10, 8]} />
          <meshBasicMaterial
            color={i === 0 ? "#fff4e6" : "#ec8a5e"}
            transparent
            opacity={i === 0 ? 1 : 0.55 - i * 0.05}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Camera choreography                                                */
/* ------------------------------------------------------------------ */

const DIST = { idle: 3.75, focus: 3.25, idleMobile: 4.35, focusMobile: 3.7 };
const tmpDir = new THREE.Vector3();
const tmpPerp = new THREE.Vector3();

type Controls = ComponentRef<typeof OrbitControls>;

function Rig({
  selected,
  origin,
  reduced,
  touch,
}: {
  selected: string | null;
  origin: string;
  reduced: boolean;
  touch: boolean;
}) {
  const idle = touch ? DIST.idleMobile : DIST.idle;
  const focus = touch ? DIST.focusMobile : DIST.focus;
  const controls = useRef<Controls>(null);
  const focusDir = useRef<THREE.Vector3 | null>(null);
  const focusDist = useRef(idle);
  const animating = useRef(false);

  useEffect(() => {
    if (selected) {
      // aim a touch north of the city so the arc and label sit in frame
      const a = getAirport(selected);
      focusDir.current = latLonToVec3(a.lat + 4, a.lon).normalize();
      focusDist.current = focus;
    } else {
      focusDir.current = null;
      focusDist.current = idle;
    }
    animating.current = true;
  }, [selected, idle, focus]);

  // On a new origin, swing back toward it so the fan of arcs reads.
  useEffect(() => {
    if (selected) return;
    const a = getAirport(origin);
    focusDir.current = latLonToVec3(a.lat + 6, a.lon + 18).normalize();
    animating.current = true;
  }, [origin, selected]);

  useFrame((state, dt) => {
    const c = controls.current;
    if (!c || !animating.current) return;
    const k = reduced ? 1 : 1 - Math.exp(-dt * 2.4);
    const cam = state.camera.position;
    const len = cam.length();
    tmpDir.copy(cam).divideScalar(len);
    let done = true;
    const target = focusDir.current;
    if (target) {
      if (tmpDir.dot(target) < -0.98) {
        tmpPerp.set(0, 1, 0).cross(tmpDir).normalize();
        tmpDir.addScaledVector(tmpPerp, 0.1);
      }
      tmpDir.lerp(target, k).normalize();
      if (tmpDir.angleTo(target) > 0.002) done = false;
    }
    const nl = len + (focusDist.current - len) * k;
    if (Math.abs(nl - focusDist.current) > 0.004) done = false;
    cam.copy(tmpDir).multiplyScalar(nl);
    c.update();
    if (done) {
      animating.current = false;
      if (!selected) focusDir.current = null;
    }
  });

  return (
    <OrbitControls
      ref={controls}
      enablePan={false}
      enableZoom={false}
      enableRotate={!touch}
      enableDamping
      dampingFactor={0.06}
      rotateSpeed={0.45}
      minDistance={2.9}
      maxDistance={6}
      minPolarAngle={0.35}
      maxPolarAngle={Math.PI - 0.35}
      autoRotate={!reduced && !selected}
      autoRotateSpeed={0.35}
      onStart={() => {
        animating.current = false;
      }}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Root                                                               */
/* ------------------------------------------------------------------ */

export type GlobeSceneProps = {
  /** Render loop runs only while true (section near the viewport). */
  active: boolean;
  origin: string;
  selected: string | null;
  onSelect: (code: string) => void;
  reduced?: boolean;
  mobile?: boolean;
};

function World({ origin, selected, onSelect, reduced = false, mobile = false }: Omit<GlobeSceneProps, "active">) {
  const [hovered, setHovered] = useState<string | null>(null);
  const originAirport = getAirport(origin);
  const arcs = useMemo(
    () =>
      AIRPORTS.filter((a) => a.code !== origin).map((a, i) => ({
        code: a.code,
        curve: arcCurve(originAirport, a),
        delay: 0.15 + i * 0.09,
      })),
    [origin, originAirport]
  );
  const hot = arcs.find((a) => a.code === selected);

  useEffect(() => {
    document.body.style.cursor = hovered ? "pointer" : "";
  }, [hovered]);
  useEffect(() => () => void (document.body.style.cursor = ""), []);

  return (
    <>
      <Stars count={mobile ? 500 : 1100} />
      <Earth segments={mobile ? 64 : 112} />
      {arcs.map((a) => (
        <Arc key={`${origin}-${a.code}`} curve={a.curve} hot={a.code === selected} delay={a.delay} reduced={reduced} />
      ))}
      {hot && <Comet key={`${origin}-${hot.code}`} curve={hot.curve} reduced={reduced} />}
      {AIRPORTS.map((a) => (
        <Marker
          key={a.code}
          airport={a}
          kind={a.code === origin ? "origin" : a.code === selected ? "selected" : "idle"}
          hovered={hovered === a.code}
          reduced={reduced}
          onHover={setHovered}
          onSelect={onSelect}
        />
      ))}
      <Rig selected={selected} origin={origin} reduced={reduced} touch={mobile} />
    </>
  );
}

export default function GlobeScene({ active, ...rest }: GlobeSceneProps) {
  const start = useMemo(() => latLonToVec3(26, 60, rest.mobile ? DIST.idleMobile : DIST.idle).toArray(), [rest.mobile]);
  const { dpr, monitor } = useAdaptiveDpr();
  return (
    <Canvas
      frameloop={active ? "always" : "never"}
      dpr={dpr}
      flat
      camera={{ fov: 35, near: 0.1, far: 200, position: start }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      style={{ touchAction: rest.mobile ? "pan-y" : "none" }}
    >
      {monitor}
      <World {...rest} />
    </Canvas>
  );
}
