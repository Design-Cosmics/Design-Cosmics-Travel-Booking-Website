"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { NOISE, SKY, U, defines, mulberry } from "./shaders";
import { CITY, DEP_X0, DEST_X0, RUNWAY } from "./places";
import { GEAR_H } from "./timeline";
import { LIGHTS } from "./Lights";

/** Plane / light state the ground shader needs, written by the director. */
export const GROUND = {
  plane: new THREE.Vector3(),
  amb: new THREE.Color(),
};

const f = (n: number) => n.toFixed(3);

/**
 * One camera-following ground plane for both airports and the city: wet
 * asphalt with procedural runway paint, taxiways, apron, grass, the
 * destination's street glow and river, a landing-light pool and a soft
 * contact shadow under the aircraft. Fogged into the sky's own horizon.
 */
export function FilmGround({ lite }: { lite: boolean }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        depthWrite: false,
        defines: defines(lite),
        uniforms: {
          ...U,
          uGround: { value: 1 },
          uLanding: { value: 1 },
          uCity: { value: 0 },
          uPlane: { value: new THREE.Vector3() },
          uAmb: { value: new THREE.Color() },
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
          uniform float uTime, uGround, uLanding, uCity;
          uniform vec3 uPlane, uAmb;
          varying vec3 vWorld;
          ${NOISE}
          ${SKY}
          const float RL = ${f(RUNWAY.length)};
          float band(float v, float c, float w){ return 1.0 - smoothstep(w * 0.5, w * 0.5 + 0.05, abs(v - c)); }
          float box(vec2 p, vec2 a, vec2 b){ return step(a.x, p.x) * step(p.x, b.x) * step(a.y, p.y) * step(p.y, b.y); }

          // x: runway surface, y: paint
          vec2 runway(vec2 p){
            float m = box(p, vec2(0.0, -5.0), vec2(RL, 5.0));
            float q = RL - p.x;
            float paint = band(abs(p.y), 4.7, 0.22);
            paint += band(p.y, 0.0, 0.28) * step(mod(p.x, 10.0), 6.0) * step(14.0, p.x) * step(14.0, q);
            float keys = step(0.7, abs(p.y)) * step(abs(p.y), 4.3) * step(fract(abs(p.y) / 0.6), 0.62);
            paint += keys * (box(p, vec2(2.0, -6.0), vec2(9.0, 6.0)) + box(vec2(q, p.y), vec2(2.0, -6.0), vec2(9.0, 6.0)));
            float aim = step(1.5, abs(p.y)) * step(abs(p.y), 2.6);
            paint += aim * (box(vec2(p.x, 0.0), vec2(70.0, -1.0), vec2(82.0, 1.0)) + box(vec2(q, 0.0), vec2(70.0, -1.0), vec2(82.0, 1.0)));
            float tdz = step(1.4, abs(p.y)) * step(abs(p.y), 2.2);
            paint += tdz * (box(vec2(p.x, 0.0), vec2(40.0, -1.0), vec2(46.0, 1.0)) + box(vec2(p.x, 0.0), vec2(110.0, -1.0), vec2(116.0, 1.0)));
            return vec2(m, clamp(paint, 0.0, 1.0) * m);
          }
          // x: taxiway surface, y: yellow line
          vec2 taxi(vec2 p){
            float m = box(p, vec2(-40.0, -37.6), vec2(RL + 20.0, -30.4));
            float line = band(p.y, -34.0, 0.18) * m;
            for (int i = 0; i < 4; i++){
              float cx = i == 0 ? -10.0 : i == 1 ? 170.0 : i == 2 ? 420.0 : RL - 10.0;
              float c = box(p, vec2(cx - 3.6, -34.0), vec2(cx + 3.6, -5.0));
              m = max(m, c);
              line = max(line, band(p.x, cx, 0.18) * c);
            }
            return vec2(m, line);
          }

          void main(){
            vec3 v = normalize(vWorld - cameraPosition);
            float dist = length(vWorld - cameraPosition);
            vec2 w = vWorld.xz;
            float n = fbm(w * 0.05);
            float n2 = noise(w * 0.9);

            // Base: grass, then paved areas on top.
            vec3 col = mix(vec3(0.035, 0.045, 0.045), vec3(0.05, 0.055, 0.05), n);
            float wet = 0.22;

            vec2 depR = runway(w - vec2(${f(DEP_X0)}, 0.0));
            vec2 dstR = runway(w - vec2(${f(DEST_X0)}, 0.0));
            vec2 depT = taxi(w - vec2(${f(DEP_X0)}, 0.0));
            vec2 dstT = taxi(w - vec2(${f(DEST_X0)}, 0.0));
            float apron = box(w, vec2(-285.0, -120.0), vec2(45.0, -58.0));
            float paved = max(max(depR.x, dstR.x), max(max(depT.x, dstT.x), apron));
            vec3 asphalt = vec3(0.05, 0.055, 0.07) * (0.8 + 0.4 * n2) * (0.85 + 0.3 * n);
            vec3 concrete = vec3(0.085, 0.085, 0.1) * (0.85 + 0.25 * n2);
            col = mix(col, apron > 0.5 ? concrete : asphalt, paved);
            wet = mix(wet, 0.9, paved);
            float paintFade = 1.0 - smoothstep(90.0, 420.0, dist);
            float paint = max(depR.y, dstR.y) * paintFade;
            col = mix(col, vec3(0.62, 0.6, 0.58) * (0.75 + 0.25 * n2), paint * 0.85);
            col = mix(col, vec3(0.6, 0.45, 0.12), max(depT.y, dstT.y) * paintFade * 0.8);
            wet *= 1.0 - paint * 0.5;

            // Ambient sky light.
            col *= uAmb * 2.2;

            // Apron floods.
            float flood = apron * exp(-pow((w.y + 70.0) / 26.0, 2.0)) * (0.7 + 0.3 * cos((w.x + 270.0) / 38.0 * 6.283));
            col += vec3(1.0, 0.72, 0.42) * flood * 0.16;

            // Pools under runway edge lights.
            for (int k = 0; k < 2; k++){
              float x0 = k == 0 ? ${f(DEP_X0)} : ${f(DEST_X0)};
              vec2 p = w - vec2(x0, 0.0);
              float inR = step(-2.0, p.x) * step(p.x, RL + 2.0);
              float dx = mod(p.x + 6.0, 12.0) - 6.0;
              float dz = abs(p.y) - 5.6;
              col += vec3(1.0, 0.85, 0.65) * exp(-(dx * dx + dz * dz) * 0.5) * 0.12 * inR;
            }

            // Destination city: warm street glow seen from above, dark river.
            vec2 cc = w - vec2(${f(CITY.cx)}, ${f(CITY.cz)});
            float e = dot(cc / vec2(${f(CITY.rx)}, ${f(CITY.rz)}), cc / vec2(${f(CITY.rx)}, ${f(CITY.rz)}));
            float dens = exp(-e * 1.7) * (0.45 + 0.75 * fbm(w / 230.0));
            float cr = cos(${f(CITY.rot)}), sr = sin(${f(CITY.rot)});
            vec2 lc = vec2(cc.x * cr + cc.y * sr, -cc.x * sr + cc.y * cr);
            vec2 g = abs(fract(lc / ${f(CITY.street)}) - 0.5);
            float streets = smoothstep(0.42, 0.5, max(g.x, g.y)) * (1.0 - smoothstep(200.0, 900.0, dist));
            float rz = 380.0 + 230.0 * sin((w.x - ${f(DEST_X0)}) / 520.0) + 90.0 * sin(w.x / 170.0);
            float river = 1.0 - smoothstep(0.0, 6.0, abs(w.y - rz) - (26.0 + 8.0 * sin(w.x / 90.0)));
            float airportDark = box(w, vec2(${f(DEST_X0 - 230)}, -140.0), vec2(${f(DEST_X0 + RUNWAY.length + 60)}, 140.0));
            float city = dens * (1.0 - river) * (1.0 - airportDark) * uCity;
            // Streets break up with noise so they read as lit blocks, not a neon grid.
            col += vec3(1.0, 0.55, 0.25) * city * (0.05 + streets * 0.085 * smoothstep(0.35, 0.75, fbm(w / 60.0)));
            col = mix(col, vec3(0.01, 0.012, 0.02), river * uCity);
            wet = mix(wet, 1.0, river * uCity);

            // Landing / taxi light pool ahead of the aircraft.
            float alt = uPlane.y - ${f(GEAR_H)};
            vec2 lp = w - (uPlane.xz + vec2(34.0, 0.0));
            float pool = exp(-(lp.x * lp.x / 1100.0 + lp.y * lp.y / 46.0)) * uLanding * exp(-max(alt - 1.0, 0.0) * 0.12);
            col += vec3(1.0, 0.92, 0.8) * pool * 0.55;

            // Wet sheen: reflect the sky at grazing angles, broken up by puddles.
            vec3 r = reflect(v, vec3(0.0, 1.0, 0.0));
            float puddle = 0.45 + 0.55 * smoothstep(0.35, 0.7, fbm(w * 0.07 + 3.0));
            float fres = 0.03 + 0.97 * pow(1.0 - max(-v.y, 0.0), 5.0);
            col = mix(col, skyColor(r), clamp(fres * wet * puddle, 0.0, 0.85));
            col += vec3(1.0, 0.92, 0.8) * pool * fres * wet * 0.4;

            // Soft contact shadow under the aircraft.
            vec2 sd = w - uPlane.xz;
            float sh = exp(-(sd.x * sd.x / 30.0 + sd.y * sd.y / 1.3)) + 0.7 * exp(-((sd.x - 0.3) * (sd.x - 0.3) / 5.0 + sd.y * sd.y / 42.0));
            col *= 1.0 - 0.6 * clamp(sh, 0.0, 1.0) * exp(-max(alt, 0.0) * 0.12);

            float fog = max(fogAmount(dist, 1.0), 1.0 - uGround);
            col = mix(col, fogTint(v), fog);
            gl_FragColor = vec4(col, 1.0);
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
    m.visible = LIGHTS.ground > 0.002;
    m.position.set(camera.position.x, 0, camera.position.z);
    const u = (m.material as THREE.ShaderMaterial).uniforms;
    u.uGround.value = LIGHTS.ground;
    u.uLanding.value = LIGHTS.landing;
    u.uCity.value = LIGHTS.city;
    u.uPlane.value.copy(GROUND.plane);
    u.uAmb.value.copy(GROUND.amb);
  });
  return (
    <mesh ref={ref} material={mat} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-8} frustumCulled={false}>
      <planeGeometry args={[14000, 14000, 1, 1]} />
    </mesh>
  );
}

/** Terminal, tower and stands on the departure side. */
export function Terminal() {
  const windows = useMemo(() => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 32;
    const g = c.getContext("2d")!;
    g.fillStyle = "#000";
    g.fillRect(0, 0, 1024, 32);
    const rnd = mulberry(3);
    for (let x = 0; x < 1024; x += 8) {
      const lit = rnd();
      g.fillStyle = lit < 0.12 ? "#20140c" : lit < 0.8 ? "#ffb468" : "#ffe1b8";
      g.globalAlpha = 0.45 + rnd() * 0.55;
      g.fillRect(x + 1, 4, 6, 24);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => () => windows?.dispose(), [windows]);

  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    if (ref.current) ref.current.visible = LIGHTS.airport > 0.002;
  });
  return (
    <group ref={ref}>
      <mesh position={[-120, 6, -131]}>
        <boxGeometry args={[290, 12, 22]} />
        <meshStandardMaterial color="#0e111c" roughness={0.85} metalness={0.1} />
      </mesh>
      <mesh position={[-120, 12.6, -131]}>
        <boxGeometry args={[294, 1.2, 25]} />
        <meshStandardMaterial color="#151927" roughness={0.6} metalness={0.4} />
      </mesh>
      {windows && (
        <mesh position={[-120, 6.2, -119.9]}>
          <planeGeometry args={[286, 6.5]} />
          <meshBasicMaterial map={windows} color={[1.6, 1.4, 1.2]} toneMapped={false} />
        </mesh>
      )}
      {/* Jet bridges */}
      {[-240, -180, -120, -60, 0].map((x) => (
        <mesh key={x} position={[x, 4.2, -112]}>
          <boxGeometry args={[2.4, 2.4, 16]} />
          <meshStandardMaterial color="#1a1e2c" roughness={0.7} />
        </mesh>
      ))}
      {/* Tower */}
      <mesh position={[60, 14, -150]}>
        <cylinderGeometry args={[1.3, 2, 28, 16]} />
        <meshStandardMaterial color="#141826" roughness={0.8} />
      </mesh>
      <mesh position={[60, 30.2, -150]}>
        <cylinderGeometry args={[3.4, 2.6, 3.2, 16]} />
        <meshBasicMaterial color={[0.35, 0.75, 0.7]} toneMapped={false} />
      </mesh>
      <mesh position={[60, 32.4, -150]}>
        <cylinderGeometry args={[2.2, 3.6, 1.2, 16]} />
        <meshStandardMaterial color="#10131d" roughness={0.6} />
      </mesh>
    </group>
  );
}
