"use client";

import gsap from "gsap";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";
import { ScrollTrigger } from "gsap/ScrollTrigger";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, ScrollToPlugin);
}

export { gsap, ScrollTrigger };

const reduced = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function scrollToY(y: number, duration = 1.6): Promise<void> {
  return new Promise((resolve) => {
    gsap.to(window, {
      scrollTo: { y, autoKill: true },
      duration: reduced() ? 0 : duration,
      ease: "power3.inOut",
      onComplete: resolve,
      onInterrupt: resolve,
    });
  });
}

export function scrollToId(id: string, duration = 1.6) {
  const el = document.getElementById(id);
  if (!el) return Promise.resolve();
  return scrollToY(el.getBoundingClientRect().top + window.scrollY, duration);
}

/** Scroll to a progress point (0–1) inside the pinned flight journey. */
export function scrollToJourney(progress: number, duration = 1.8) {
  const el = document.getElementById("journey");
  if (!el) return Promise.resolve();
  const top = el.getBoundingClientRect().top + window.scrollY;
  const span = el.offsetHeight - window.innerHeight;
  return scrollToY(top + span * progress, duration);
}
