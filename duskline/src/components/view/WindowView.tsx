"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from "react";
import * as THREE from "three";
import { useInView, useMediaQuery } from "@/lib/hooks";

export type ViewScene = "sunset" | "night" | "sunrise" | "ocean" | "mountains" | "city";

export const VIEW_SCENES: { id: ViewScene; label: string; long: string }[] = [
  { id: "sunset", label: "Sunset", long: "Sunset above the clouds" },
  { id: "night", label: "Night sky", long: "Stars and the Milky Way" },
  { id: "sunrise", label: "Sunrise", long: "First light over the cloud sea" },
  { id: "ocean", label: "Ocean", long: "Glittering ocean below broken cloud" },
  { id: "mountains", label: "Mountains", long: "Snow ranges at last light" },
  { id: "city", label: "City lights", long: "A city at night from 38,000 ft" },
];

const INDEX: Record<ViewScene, number> = { sunset: 0, night: 1, sunrise: 2, ocean: 3, mountains: 4, city: 5 };

/** CSS stand-ins shown before WebGL is up (or if it is unavailable). */
const FALLBACK: Record<ViewScene, string> = {
  sunset: "linear-gradient(180deg,#1d1940 0%,#7a3f63 45%,#f09a5c 52%,#6b4a6a 60%,#3a2c4c 100%)",
  night: "linear-gradient(180deg,#03050f 0%,#0b0f26 55%,#1c1838 62%,#0b0d1c 100%)",
  sunrise: "linear-gradient(180deg,#40609c 0%,#d79c95 46%,#ffd193 50%,#b89aa8 60%,#7f7590 100%)",
  ocean: "linear-gradient(180deg,#c9a3a0 0%,#e9b48c 18%,#16314f 24%,#071a30 100%)",
  mountains: "linear-gradient(180deg,#26305c 0%,#e5967e 48%,#6c6a8e 60%,#2b2a46 100%)",
  city: "linear-gradient(180deg,#05060f 0%,#2a1c2a 26%,#3b2414 30%,#120c10 100%)",
};

const VERT = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform vec2 uRes;
uniform int uA;
uniform int uB;
uniform float uMix;

float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return s; }
float fbm3(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<3;i++){ s+=a*vn(p); p=p*2.1+vec2(3.1,1.3); a*=0.5; } return s; }

vec3 sky3(float y, vec3 hor, vec3 mid, vec3 top, float hz){
  float t = clamp((y - hz) / (0.5 - hz + 0.001), 0.0, 1.0);
  vec3 c = mix(hor, mid, smoothstep(0.0, 0.35, t));
  return mix(c, top, smoothstep(0.25, 1.0, t));
}

vec3 sunDisk(vec2 p, vec2 s, vec3 col, float r){
  float d = length(p - s);
  return col * (smoothstep(r, r*0.85, d) * 2.0 + exp(-d*9.0) * 0.55 + exp(-d*2.5) * 0.18);
}

// cloud sea seen from above the deck; returns colour, alpha in .w
vec4 cloudSea(vec2 p, float hz, float t, vec3 lit, vec3 shade, vec3 haze, float sunX, float cover){
  float d = hz - p.y;
  if (d <= 0.0) return vec4(0.0);
  float z = 0.22 / d;
  vec2 q = vec2(p.x * z * 1.2 + t * 0.06, z * 0.9);
  float n = fbm(q * 1.3);
  float n2 = fbm(q * 1.3 + vec2(0.06, -0.05));
  float body = smoothstep(cover, cover + 0.3, n);
  float light = clamp((n - n2) * 5.0 + 0.55, 0.0, 1.0);
  vec3 col = mix(shade, lit, light);
  // sun glint on the tops near the sun azimuth
  col += lit * exp(-abs(p.x - sunX) * 5.0) * exp(-d * 8.0) * 0.6 * light;
  col = mix(shade * 0.85, col, body);
  float hazeAmt = exp(-d * 9.0);
  col = mix(col, haze, hazeAmt);
  return vec4(col, 1.0);
}

vec3 sceneSunset(vec2 p, float t){
  float hz = 0.04;
  vec3 c = sky3(p.y, vec3(1.0,0.56,0.27), vec3(0.62,0.28,0.42), vec3(0.11,0.09,0.25), hz);
  // high streaks of cirrus
  float ci = fbm(vec2(p.x * 1.6 + t * 0.004, p.y * 14.0));
  c += vec3(1.0,0.55,0.45) * smoothstep(0.55, 0.85, ci) * smoothstep(hz, hz + 0.18, p.y) * (1.0 - smoothstep(0.2, 0.5, p.y)) * 0.35;
  vec2 sun = vec2(0.1, hz + 0.025);
  c += sunDisk(p, sun, vec3(1.0,0.72,0.42), 0.032);
  vec4 cl = cloudSea(p, hz, t, vec3(1.0,0.62,0.42), vec3(0.32,0.18,0.33), vec3(1.0,0.6,0.38), sun.x, 0.38);
  return mix(c, cl.rgb, cl.w);
}

vec3 sceneSunrise(vec2 p, float t){
  float hz = 0.0;
  vec3 c = sky3(p.y, vec3(1.0,0.84,0.6), vec3(0.86,0.62,0.62), vec3(0.24,0.38,0.64), hz);
  vec2 sun = vec2(-0.12, hz + 0.07);
  c += sunDisk(p, sun, vec3(1.0,0.9,0.7), 0.03);
  vec4 cl = cloudSea(p, hz, t, vec3(1.0,0.86,0.76), vec3(0.55,0.5,0.66), vec3(1.0,0.84,0.7), sun.x, 0.34);
  return mix(c, cl.rgb, cl.w);
}

vec3 stars(vec2 p, float t, float density){
  vec3 s = vec3(0.0);
  for (int k = 0; k < 2; k++) {
    float sc = k == 0 ? 70.0 : 150.0;
    vec2 g = p * sc + float(k) * 17.0;
    vec2 cell = floor(g);
    float h = h21(cell);
    vec2 f = fract(g) - 0.5 - (vec2(h21(cell + 3.1), h21(cell + 7.7)) - 0.5) * 0.7;
    float on = step(1.0 - density * (k == 0 ? 0.06 : 0.12), h);
    float tw = 0.6 + 0.4 * sin(t * (1.0 + h * 3.0) + h * 40.0);
    float size = k == 0 ? 0.11 : 0.07;
    s += on * smoothstep(size, 0.0, length(f)) * tw * mix(vec3(0.75,0.82,1.0), vec3(1.0,0.86,0.72), h21(cell + 1.3)) * (k == 0 ? 1.4 : 0.8);
  }
  return s;
}

vec3 sceneNight(vec2 p, float t){
  float hz = -0.14;
  vec3 c = sky3(p.y, vec3(0.16,0.11,0.24), vec3(0.04,0.05,0.13), vec3(0.008,0.012,0.04), hz);
  // milky way: a tilted band with dust lanes
  vec2 r = vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8);
  float band = exp(-pow((r.y - 0.08) * 4.2, 2.0));
  float neb = fbm(r * 5.0 + vec2(t * 0.002, 0.0));
  float dust = fbm(r * 11.0 + 4.0);
  float mw = band * (0.45 + neb) * (1.0 - 0.75 * smoothstep(0.48, 0.66, dust));
  c += vec3(0.58,0.56,0.76) * mw * 0.45 + vec3(0.8,0.6,0.55) * band * band * neb * 0.12;
  c += stars(p + vec2(t * 0.002, 0.0), t, 1.0 + mw * 2.0) * smoothstep(hz, hz + 0.08, p.y);
  vec4 cl = cloudSea(p, hz, t, vec3(0.3,0.33,0.48), vec3(0.04,0.05,0.11), vec3(0.16,0.12,0.24), -1.0, 0.42);
  return mix(c, cl.rgb, cl.w);
}

vec3 sceneOcean(vec2 p, float t){
  float hz = 0.33;
  vec3 c = sky3(p.y, vec3(1.0,0.74,0.56), vec3(0.78,0.58,0.62), vec3(0.42,0.44,0.66), hz);
  if (p.y < hz) {
    float d = hz - p.y;
    float z = 0.3 / d;
    vec2 q = vec2(p.x * z + t * 0.025, z);
    vec3 sea = mix(vec3(0.02,0.07,0.15), vec3(0.06,0.16,0.27), fbm3(q * 3.0));
    // sun glitter path
    float sx = 0.06;
    float path = exp(-pow((p.x - sx) / (0.05 + d * 0.5), 2.0));
    float sp = vn(vec2(q.x * 90.0, q.y * 160.0) + vec2(t * 0.6, -t * 0.9));
    float sp2 = vn(vec2(q.x * 140.0, q.y * 90.0) - vec2(t * 0.4, t * 0.7));
    float glitter = pow(sp * sp2, 6.0) * 60.0;
    sea += vec3(1.0,0.82,0.6) * (glitter * path + path * 0.18 * exp(-d * 4.0));
    // broken cloud below us, and its shadow on the water
    float z2 = 0.18 / d;
    vec2 cq = vec2(p.x * z2 + t * 0.06, z2 * 1.1);
    float cn = fbm(cq * 1.6);
    float sh = smoothstep(0.52, 0.66, fbm(cq * 1.6 + vec2(-0.08, 0.1)));
    sea *= 1.0 - sh * 0.45;
    float cloud = smoothstep(0.5, 0.68, cn) * smoothstep(0.02, 0.12, d);
    float lit = clamp((cn - fbm(cq * 1.6 + vec2(0.05, 0.05))) * 6.0 + 0.6, 0.0, 1.0);
    vec3 cc = mix(vec3(0.62,0.58,0.7), vec3(1.0,0.9,0.82), lit);
    sea = mix(sea, cc, cloud * 0.95);
    sea = mix(sea, vec3(0.9,0.68,0.62), exp(-d * 14.0) * 0.9);
    c = sea;
  }
  return c;
}

float ridge(float x, float k){
  float n = fbm(vec2(x, k * 3.7));
  float r = 1.0 - abs(2.0 * vn(vec2(x * 2.3, k * 5.1)) - 1.0);
  return n * 0.7 + r * r * 0.35;
}

vec3 sceneMountains(vec2 p, float t){
  vec3 c = sky3(p.y, vec3(1.0,0.66,0.5), vec3(0.66,0.42,0.55), vec3(0.15,0.17,0.37), -0.05);
  c += sunDisk(p, vec2(-0.32, 0.02), vec3(1.0,0.7,0.45), 0.028) * 0.7;
  vec3 haze = vec3(0.86,0.6,0.6);
  for (int i = 0; i < 4; i++) {
    float k = float(i);
    float freq = 1.6 + k * 1.1;
    float speed = 0.004 + k * 0.012;
    float x = p.x * freq + t * speed + k * 13.0;
    float base = 0.02 - k * 0.11;
    float amp = 0.32 - k * 0.04;
    float h = base + ridge(x, k) * amp;
    if (p.y < h) {
      float e = 0.01;
      float slope = (ridge(x + e * freq, k) - ridge(x - e * freq, k)) * amp / (2.0 * e);
      float depth = k / 3.0;
      vec3 rock = mix(vec3(0.5,0.42,0.55), vec3(0.08,0.07,0.13), depth);
      vec3 snowLit = mix(vec3(1.0,0.8,0.74), vec3(1.0,0.72,0.6), depth);
      vec3 snowSh = mix(vec3(0.62,0.58,0.75), vec3(0.32,0.32,0.5), depth);
      float snowLine = h - (0.05 + 0.05 * fbm(vec2(x * 6.0, k)));
      float snow = smoothstep(snowLine - 0.01, snowLine + 0.01, p.y) * (1.0 - depth * 0.35);
      float light = smoothstep(-0.2, 0.6, -slope);
      vec3 sn = mix(snowSh, snowLit, light);
      vec3 col = mix(rock, sn, snow);
      // valley haze
      col = mix(col, haze, (1.0 - depth) * 0.45);
      col = mix(col, haze * 0.55, smoothstep(0.0, -0.4, p.y - h) * 0.4);
      c = col;
    }
  }
  return c;
}

vec3 sceneCity(vec2 p, float t){
  float hz = 0.3;
  vec3 c = sky3(p.y, vec3(0.42,0.24,0.2), vec3(0.1,0.07,0.14), vec3(0.015,0.02,0.05), hz);
  c += stars(p, t, 0.4) * smoothstep(hz + 0.05, 0.5, p.y);
  if (p.y < hz) {
    float d = hz - p.y;
    float z = 0.35 / d;
    vec2 q = vec2(p.x * z + t * 0.02, z + t * 0.0);
    float urban = smoothstep(0.38, 0.62, fbm3(q * 0.45 + 2.0));
    float river = smoothstep(0.02, 0.0, abs(fbm3(q * 0.25 + 7.0) - 0.5) - 0.0);
    vec3 col = vec3(0.012,0.012,0.025);
    // streets: grid with sodium-orange dots
    vec2 g = q * vec2(6.0, 6.0);
    vec2 cell = floor(g);
    vec2 f = fract(g);
    float street = max(smoothstep(0.06, 0.0, abs(f.x - 0.5)), smoothstep(0.06, 0.0, abs(f.y - 0.5)));
    float bulbs = step(0.35, h21(floor(g * 4.0)));
    vec3 sodium = vec3(1.0,0.58,0.22);
    // buildings: small white/warm points
    vec2 bg = q * 22.0;
    vec2 bc = floor(bg);
    float b = step(0.82, h21(bc)) * smoothstep(0.35, 0.0, length(fract(bg) - 0.5));
    vec3 near = sodium * street * bulbs * 0.9 + mix(vec3(1.0,0.9,0.75), vec3(0.75,0.85,1.0), h21(bc + 2.0)) * b * 1.2;
    near *= 0.85 + 0.15 * sin(t * 2.0 + h21(cell) * 30.0);
    // average glow where detail falls below a pixel
    float far = smoothstep(2.0, 6.5, z);
    vec3 glow = sodium * 0.32 + vec3(0.3,0.28,0.25);
    col += mix(near, glow * 0.55, far) * urban * (1.0 - river);
    col += vec3(0.06,0.06,0.1) * river * (1.0 - far);
    // highways: brighter lines across the plain
    float hw = smoothstep(0.012, 0.0, abs(fract(q.x * 0.35 + q.y * 0.12) - 0.5)) * (1.0 - far);
    col += vec3(1.0,0.75,0.45) * hw * 0.5 * (0.3 + urban);
    // light dome at the horizon and wisps of cloud over the city
    col = mix(col, vec3(0.45,0.26,0.2), exp(-d * 10.0) * 0.85);
    float w = smoothstep(0.55, 0.8, fbm(vec2(p.x * 2.0 + t * 0.03, p.y * 5.0)));
    col = mix(col, vec3(0.22,0.17,0.2), w * 0.5);
    c = col;
  }
  return c;
}

vec3 scene(int id, vec2 p, float t){
  if (id == 0) return sceneSunset(p, t);
  if (id == 1) return sceneNight(p, t);
  if (id == 2) return sceneSunrise(p, t);
  if (id == 3) return sceneOcean(p, t);
  if (id == 4) return sceneMountains(p, t);
  return sceneCity(p, t);
}

void main(){
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);
  // a gentle bank of the aircraft
  float roll = sin(uTime * 0.07) * 0.025;
  p = mat2(cos(roll), -sin(roll), sin(roll), cos(roll)) * p;
  p.y += sin(uTime * 0.11) * 0.008;
  vec3 col = scene(uA, p, uTime);
  if (uMix > 0.001) col = mix(col, scene(uB, p, uTime), smoothstep(0.0, 1.0, uMix));
  // acrylic falloff toward the edges + dither
  col *= 1.0 - 0.22 * pow(length((vUv - 0.5) * vec2(1.0, 0.9)) * 1.4, 2.0);
  col = col / (1.0 + col * 0.18);
  col += (h21(gl_FragCoord.xy + fract(uTime)) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`;

type GL = {
  renderer: THREE.WebGLRenderer;
  mat: THREE.ShaderMaterial;
  scene: THREE.Scene;
  cam: THREE.Camera;
  ro: ResizeObserver;
  render: () => void;
};

/**
 * An aircraft window onto a procedural sky. One fullscreen fragment shader in
 * a single canvas; the window shade is DOM and can be dragged up and down.
 */
export function WindowView({ scene, className = "" }: { scene: ViewScene; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const canvasHost = useRef<HTMLDivElement>(null);
  const pane = useRef<HTMLDivElement>(null);
  const gl = useRef<GL | null>(null);
  const mix = useRef({ a: INDEX[scene], b: INDEX[scene], m: 0 });
  const [ready, setReady] = useState(false);
  const [shade, setShade] = useState(0.14);
  const [dragging, setDragging] = useState(false);
  const inView = useInView(host, "100% 0px 100% 0px");
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");

  // Lazily create the renderer when first near the viewport; keep it until unmount.
  useEffect(() => {
    if (!inView || gl.current || !canvasHost.current) return;
    const el = canvasHost.current;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: "low-power" });
    } catch {
      return;
    }
    const small = window.matchMedia("(max-width: 767px)").matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.25 : 1.75));
    renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    el.appendChild(renderer.domElement);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        uTime: { value: 40 },
        uRes: { value: new THREE.Vector2(1, 1) },
        uA: { value: mix.current.a },
        uB: { value: mix.current.b },
        uMix: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
    });
    const s = new THREE.Scene();
    s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
    const cam = new THREE.Camera();
    const resize = () => {
      const w = el.clientWidth || 1;
      const h = el.clientHeight || 1;
      renderer.setSize(w, h, false);
      mat.uniforms.uRes.value.set(w, h);
    };
    resize();
    const ro = new ResizeObserver(() => {
      resize();
      renderer.render(s, cam);
    });
    ro.observe(el);
    const g: GL = {
      renderer,
      mat,
      scene: s,
      cam,
      ro,
      render: () => {
        mat.uniforms.uA.value = mix.current.a;
        mat.uniforms.uB.value = mix.current.b;
        mat.uniforms.uMix.value = mix.current.m;
        renderer.render(s, cam);
      },
    };
    gl.current = g;
    g.render();
    // first frame is up: reveal the canvas (state change from an async-ish init)
    requestAnimationFrame(() => setReady(true));
  }, [inView]);

  // Dispose on unmount.
  useEffect(
    () => () => {
      const g = gl.current;
      if (!g) return;
      g.ro.disconnect();
      g.scene.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
      g.mat.dispose();
      g.renderer.dispose();
      g.renderer.forceContextLoss();
      g.renderer.domElement.remove();
      gl.current = null;
    },
    []
  );

  // Scene changes: cross-dissolve in the shader.
  useEffect(() => {
    const m = mix.current;
    const next = INDEX[scene];
    if (next === m.b && m.m === 0 && m.a === next) return;
    if (reduced) {
      m.a = m.b = next;
      m.m = 0;
    } else {
      if (m.m > 0) m.a = m.b; // jump over an unfinished dissolve
      m.b = next;
      m.m = 0.0001;
    }
    gl.current?.render();
  }, [scene, reduced]);

  // Animation loop while visible.
  useEffect(() => {
    if (!inView || !ready) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const g = gl.current;
      const m = mix.current;
      if (g) {
        if (m.a !== m.b) {
          m.m += dt / 1.2;
          if (m.m >= 1) {
            m.a = m.b;
            m.m = 0;
          }
        }
        if (!reduced) g.mat.uniforms.uTime.value += dt;
        g.render();
      }
      if (!reduced || m.a !== m.b) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, ready, reduced, scene]);

  /* -------- shade -------- */
  const setFromPointer = (clientY: number) => {
    const r = pane.current?.getBoundingClientRect();
    if (!r) return;
    setShade(Math.min(0.96, Math.max(0.04, (clientY - r.top) / r.height)));
  };
  const onDown = (e: RPointerEvent<HTMLDivElement>) => {
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  };
  const onMove = (e: RPointerEvent<HTMLDivElement>) => {
    if (dragging) setFromPointer(e.clientY);
  };
  const onUp = () => {
    setDragging(false);
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowDown") setShade((s) => Math.min(0.96, s + 0.08));
    else if (e.key === "ArrowUp") setShade((s) => Math.max(0.04, s - 0.08));
    else return;
    e.preventDefault();
  };

  const pct = Math.round(shade * 100);

  return (
    <figure ref={host} className={`relative ${className}`}>
      <div className="relative aspect-[5/7] w-full">
        {/* outer ivory bezel */}
        <div
          className="absolute inset-0 shadow-[0_40px_80px_-30px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.8),inset_0_-6px_14px_rgba(120,95,70,0.25)]"
          style={{ borderRadius: "46% / 34%", background: "linear-gradient(160deg,#fbf8f3 0%,#ede5d9 45%,#d8ccbb 100%)" }}
        />
        {/* recess */}
        <div
          className="absolute inset-[6.5%] shadow-[inset_0_10px_22px_rgba(70,50,35,0.4),inset_0_-2px_6px_rgba(255,255,255,0.5)]"
          style={{ borderRadius: "46% / 34%", background: "linear-gradient(180deg,#d6c9b6 0%,#eae2d5 70%,#f3ede4 100%)" }}
        />
        {/* the pane */}
        <div
          ref={pane}
          className="absolute inset-[13%] overflow-hidden"
          style={{ borderRadius: "46% / 33%", background: FALLBACK[scene], transition: "background 0.8s" }}
        >
          <div
            ref={canvasHost}
            className="absolute inset-0 transition-opacity duration-700"
            style={{ opacity: ready ? 1 : 0 }}
            aria-hidden
          />
          {/* acrylic reflections */}
          <div className="pointer-events-none absolute inset-0 mix-blend-screen bg-[linear-gradient(118deg,rgba(255,255,255,0.16)_0%,rgba(255,255,255,0.03)_26%,transparent_44%,transparent_70%,rgba(255,255,255,0.06)_76%,transparent_82%)]" />
          <div className="pointer-events-none absolute -left-[20%] top-[6%] h-[30%] w-[60%] rotate-[-24deg] rounded-full bg-white/[0.05] blur-xl" />

          {/* window shade */}
          <div
            role="slider"
            tabIndex={0}
            aria-label="Window shade"
            aria-valuemin={4}
            aria-valuemax={96}
            aria-valuenow={pct}
            aria-valuetext={`Shade ${pct}% lowered`}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onKeyDown={onKey}
            className="absolute inset-x-0 top-0 cursor-ns-resize touch-none outline-none focus-visible:[&>span]:ring-2 focus-visible:[&>span]:ring-ember"
            style={{
              height: `${pct}%`,
              transition: dragging ? "none" : "height 0.35s cubic-bezier(0.22,1,0.36,1)",
              background:
                "repeating-linear-gradient(180deg,rgba(0,0,0,0) 0px,rgba(0,0,0,0) 9px,rgba(110,90,70,0.10) 10px),linear-gradient(180deg,#efe7da 0%,#f6f1e9 60%,#e6dccd 100%)",
              boxShadow: "0 8px 18px -6px rgba(0,0,0,0.55)",
            }}
          >
            <div className="absolute inset-x-0 bottom-0 h-[10px] bg-[linear-gradient(180deg,#e3d8c8,#cbbda9)] shadow-[0_2px_4px_rgba(0,0,0,0.35)]" />
            <span className="absolute bottom-[3px] left-1/2 h-[7px] w-[26%] -translate-x-1/2 rounded-full bg-[linear-gradient(180deg,#d9c39c,#b8955f)] shadow-[0_1px_2px_rgba(0,0,0,0.4)]" />
          </div>

          {/* inner bezel shadow, above everything in the pane */}
          <div
            className="pointer-events-none absolute inset-0 shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.35),inset_0_10px_24px_rgba(0,0,0,0.5),inset_0_-4px_12px_rgba(0,0,0,0.25)]"
            style={{ borderRadius: "46% / 33%" }}
          />
        </div>
      </div>
      <figcaption className="mt-3 text-center font-mono text-[9px] uppercase leading-relaxed tracking-[0.22em] text-ivory/40">
        Simulated preview — actual views vary with route, weather and season.
      </figcaption>
    </figure>
  );
}
