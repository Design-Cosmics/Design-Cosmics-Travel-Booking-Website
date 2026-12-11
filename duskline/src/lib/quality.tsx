"use client";

import { PerformanceMonitor } from "@react-three/drei";
import { useState } from "react";

/**
 * Render-quality tiers. Integrated and mobile GPUs get lighter materials and
 * fewer area lights; every canvas starts at a resolution its GPU can hold at
 * 60 fps and then sharpens (or softens) itself from measured frame rate.
 */
export type GpuTier = "high" | "low";

let cached: GpuTier | null = null;

export function gpuTier(): GpuTier {
  if (cached) return cached;
  if (typeof window === "undefined") return "high";
  let renderer = "";
  try {
    const gl = document.createElement("canvas").getContext("webgl2") ?? document.createElement("canvas").getContext("webgl");
    if (gl) {
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      renderer = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  } catch {
    /* no WebGL info: assume a modest GPU */
    renderer = "unknown";
  }
  const weak =
    /intel|swiftshader|llvmpipe|mali|adreno|powervr|unknown/i.test(renderer) ||
    (navigator.hardwareConcurrency ?? 8) <= 4 ||
    window.matchMedia("(pointer: coarse)").matches;
  cached = weak ? "low" : "high";
  return cached;
}

/** Resolution limits per tier: [start, ceiling]. */
export function dprRange(heavy = false): [number, number] {
  const tier = gpuTier();
  const screen = typeof window === "undefined" ? 2 : Math.min(window.devicePixelRatio || 1, 2);
  if (tier === "high") return [Math.min(screen, heavy ? 1.5 : 1.75), Math.min(screen, 2)];
  return [Math.min(screen, heavy ? 1 : 1.15), Math.min(screen, heavy ? 1.35 : 1.5)];
}

/**
 * Adaptive resolution for one canvas. Returns the current dpr and a monitor
 * element to place inside the <Canvas>. Steps are small and debounced by
 * drei's PerformanceMonitor, so the picture never visibly "pumps".
 */
export function useAdaptiveDpr(heavy = false) {
  const [range] = useState(() => dprRange(heavy));
  const [dpr, setDpr] = useState(range[0]);
  const monitor = (
    <PerformanceMonitor
      ms={400}
      iterations={6}
      bounds={() => [50, 58]}
      flipflops={4}
      onIncline={() => setDpr((d) => Math.min(range[1], +(d + 0.15).toFixed(2)))}
      onDecline={() => setDpr((d) => Math.max(1, +(d - 0.2).toFixed(2)))}
      onFallback={() => setDpr(1)}
    />
  );
  return { dpr, monitor };
}
