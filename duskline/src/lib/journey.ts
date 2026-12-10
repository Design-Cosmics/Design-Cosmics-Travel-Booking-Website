import type { CabinId } from "@/mock/cabins";

/**
 * Mutable, render-free channel between scroll (GSAP), DOM overlays and the
 * WebGL scene. Values are written every frame, so they live outside React.
 */
export const journey = {
  /** Raw scroll progress of the pinned flight section, 0 → 1. */
  progress: 0,
  /** Damped progress used by the camera. */
  smooth: 0,
  /** 0 = whole plane, 1 = zoomed into a cabin. */
  seatBlend: 0,
  seatMode: false,
  focusCabin: "economy" as CabinId,
  /** Hovered cabin in the cutaway (for highlight), or null. */
  hoverCabin: null as CabinId | null,
  pointer: { x: 0, y: 0 },
  overlayEl: null as HTMLDivElement | null,
  /** Whether the flight canvas is on screen; pauses rendering when not. */
  active: true,
};

/** Cutaway rectangle on top of the fuselage (world units). */
export const CUTAWAY = { x0: -4.85, x1: 5.25, y: 0.74, halfWidth: 0.6, svgW: 1000, svgH: 120 };

/** Journey scroll keyframes. */
export const PHASE = { heroEnd: 0.16, showcase: 0.4, overhead: 0.62, cutawayIn: 0.66, cutawayFull: 0.74 };

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
