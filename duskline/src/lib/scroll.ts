"use client";

import gsap from "gsap";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";
import { ScrollTrigger } from "gsap/ScrollTrigger";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, ScrollToPlugin);
}

export { gsap, ScrollTrigger };

/** The smooth-scroll instance, when one is running (see SmoothScroll). */
type Smooth = { scrollTo: (y: number, o: { duration: number; easing: (t: number) => number; onComplete: () => void; force?: boolean }) => void };
let smooth: Smooth | null = null;
export function setLenis(l: Smooth | null) {
  smooth = l;
}

// power3.inOut, matching the GSAP fallback below.
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const reduced = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function scrollToY(y: number, duration = 1.6): Promise<void> {
  return new Promise((resolve) => {
    if (smooth && !reduced()) {
      // If the user takes over mid-glide Lenis drops onComplete, so also
      // resolve on a timer: callers (e.g. "choose a seat") must never hang.
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      smooth.scrollTo(y, { duration, easing: easeInOutCubic, onComplete: done, force: true });
      window.setTimeout(done, duration * 1000 + 250);
      return;
    }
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
