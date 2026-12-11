"use client";

import Lenis from "lenis";
import { useEffect } from "react";
import { gsap, ScrollTrigger, setLenis } from "@/lib/scroll";

/**
 * Inertial page scrolling. A mouse wheel moves the page in ~100px steps;
 * every scrubbed animation and 3D camera on the site then moves in steps too.
 * Lenis turns those steps into one continuous glide, driven by GSAP's ticker
 * so ScrollTrigger and the scroll position update in the same frame.
 * Touch keeps native momentum; reduced-motion keeps native scrolling.
 */
export function SmoothScroll() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lenis = new Lenis({
      lerp: 0.09,
      wheelMultiplier: 0.9,
      smoothWheel: true,
      syncTouch: false,
      allowNestedScroll: true,
      autoRaf: false,
    });
    setLenis(lenis);
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    // Dialogs lock the page by setting overflow: hidden; pause the glide then.
    const root = document.documentElement;
    const sync = () => {
      // Inline styles only: Lenis's own classes must not feed back into this.
      const locked = root.style.overflow === "hidden" || document.body.style.overflow === "hidden";
      if (locked) lenis.stop();
      else lenis.start();
    };
    const mo = new MutationObserver(sync);
    mo.observe(root, { attributes: true, attributeFilter: ["style"] });
    mo.observe(document.body, { attributes: true, attributeFilter: ["style"] });

    return () => {
      mo.disconnect();
      gsap.ticker.remove(tick);
      setLenis(null);
      lenis.destroy();
    };
  }, []);
  return null;
}
