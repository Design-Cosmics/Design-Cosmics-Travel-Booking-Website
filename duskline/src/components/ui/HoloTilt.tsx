"use client";

import { motion, useMotionTemplate, useMotionValue, useSpring, useTransform } from "framer-motion";
import type { ReactNode } from "react";

/**
 * Turns its child into a physical object: it tilts toward the pointer with
 * spring physics, a gloss highlight follows the light, and an iridescent
 * foil (the Duskline dusk spectrum) shimmers across it like a security foil.
 */
export function HoloTilt({ children, className = "", max = 10 }: { children: ReactNode; className?: string; max?: number }) {
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const sx = useSpring(px, { stiffness: 140, damping: 18 });
  const sy = useSpring(py, { stiffness: 140, damping: 18 });
  const rotateY = useTransform(sx, [0, 1], [-max, max]);
  const rotateX = useTransform(sy, [0, 1], [max * 0.8, -max * 0.8]);
  const gx = useTransform(sx, (v) => `${v * 100}%`);
  const gy = useTransform(sy, (v) => `${v * 100}%`);
  const foilX = useTransform(sx, [0, 1], [0, 100]);
  const gloss = useMotionTemplate`radial-gradient(circle at ${gx} ${gy}, rgba(255,240,220,0.28), transparent 45%)`;
  const foil = useMotionTemplate`linear-gradient(115deg, transparent 20%, rgba(217,133,96,0.22) ${foilX}%, rgba(121,98,126,0.25) calc(${foilX}% + 8%), rgba(140,190,255,0.18) calc(${foilX}% + 16%), rgba(214,181,138,0.22) calc(${foilX}% + 24%), transparent calc(${foilX}% + 40%))`;

  return (
    <motion.div
      className={`relative [transform-style:preserve-3d] ${className}`}
      style={{ rotateX, rotateY }}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        px.set((e.clientX - r.left) / r.width);
        py.set((e.clientY - r.top) / r.height);
      }}
      onPointerLeave={() => {
        px.set(0.5);
        py.set(0.5);
      }}
    >
      {children}
      <motion.div aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] mix-blend-color-dodge" style={{ background: foil }} />
      <motion.div aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit]" style={{ background: gloss }} />
    </motion.div>
  );
}
