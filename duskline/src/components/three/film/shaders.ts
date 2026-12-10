import * as THREE from "three";

/**
 * Uniforms shared by every film shader. One film canvas exists at a time, so
 * a module-level object is the simplest way to keep sky, ground, clouds and
 * lights on the same grade. The director writes these every frame.
 */
export const U = {
  uTime: { value: 0 },
  uZenith: { value: new THREE.Color() },
  uHorizon: { value: new THREE.Color() },
  uHorizonSun: { value: new THREE.Color() },
  uPlanet: { value: new THREE.Color() },
  uFogColor: { value: new THREE.Color() },
  uSunColor: { value: new THREE.Color() },
  uSunDir: { value: new THREE.Vector3(0, 0.05, -1) },
  uSunGlow: { value: 1 },
  uWhite: { value: 0 },
  uFogDensity: { value: 0.002 },
  uStars: { value: 0 },
  uLimb: { value: 0 },
  uDip: { value: 0 },
  uCurve: { value: 0 },
  uCamFwd: { value: new THREE.Vector3(1, 0, 0) },
};

export const NOISE = /* glsl */ `
  float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    vec2 u = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
  }
  float fbm(vec2 p){
    float v = 0.0, a = 0.5;
    mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
    for (int i = 0; i < FBM_OCT; i++){ v += a*noise(p); p = m*p; a *= 0.5; }
    return v;
  }
`;

/** Sky gradient with sun glow, curved atmospheric limb and white-out. */
export const SKY = /* glsl */ `
  uniform vec3 uZenith, uHorizon, uHorizonSun, uPlanet, uFogColor, uSunColor, uSunDir, uCamFwd;
  uniform float uSunGlow, uWhite, uFogDensity, uStars, uLimb, uDip, uCurve;

  // Height of direction d above the (possibly curved, dipped) horizon.
  float horizonRel(vec3 d){
    vec2 f = normalize(uCamFwd.xz + vec2(1e-5));
    vec2 x = normalize(d.xz + vec2(1e-5));
    float ang = acos(clamp(dot(f, x), -1.0, 1.0));
    return d.y + uDip + uCurve * ang * ang * 0.22;
  }

  vec3 skyColor(vec3 d){
    float rel = horizonRel(d);
    vec2 sxz = normalize(uSunDir.xz + vec2(1e-5));
    float s = max(dot(normalize(d.xz + vec2(1e-5)), sxz), 0.0);
    vec3 hor = mix(uHorizon, uHorizonSun, pow(s, 2.6));
    float up = max(rel, 0.0);
    vec3 col = mix(hor, uZenith, pow(smoothstep(0.0, 0.62, up), 0.55));

    // Sun glow and disc (hidden when below the limb).
    float sd = max(dot(d, normalize(uSunDir)), 0.0);
    float above = smoothstep(-0.01, 0.01, rel);
    col += uSunColor * (pow(sd, 6.0) * 0.32 + pow(sd, 48.0) * 0.55) * uSunGlow * mix(0.35, 1.0, above);
    col += vec3(1.0, 0.86, 0.68) * smoothstep(0.99955, 0.9998, sd) * uSunGlow * 1.6 * above;

    // Below the horizon: ground haze, or the planet's night side at altitude.
    float edge = mix(0.07, 0.004, uLimb);
    vec3 planet = mix(uPlanet, mix(uHorizon, vec3(0.16, 0.32, 0.72), uLimb) * 0.55, exp(min(rel, 0.0) * mix(22.0, 70.0, uLimb)));
    col = mix(col, planet, smoothstep(0.0, -edge, rel));

    // Thin blue limb + a whisper of the warm terminator toward the sun.
    vec3 blue = vec3(0.34, 0.62, 1.0);
    col += blue * (exp(-abs(rel) * 110.0) * 0.9 + exp(-max(rel, 0.0) * 14.0) * 0.22) * uLimb;
    col += vec3(1.0, 0.48, 0.26) * exp(-abs(rel - 0.003) * 160.0) * pow(s, 3.0) * 0.7 * uLimb;
    return col;
  }

  vec3 fogTint(vec3 v){
    vec3 h = normalize(vec3(v.x, 0.004, v.z));
    return mix(skyColor(h), uFogColor, uWhite);
  }
  float fogAmount(float dist, float k){
    float f = uFogDensity * dist * k;
    return 1.0 - exp(-f * f);
  }
`;

export function defines(lite: boolean) {
  return { FBM_OCT: lite ? 4 : 6 };
}

/** Seeded PRNG (same as Atmosphere.tsx). */
export function mulberry(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
