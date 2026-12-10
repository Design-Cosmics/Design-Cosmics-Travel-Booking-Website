"use client";

import { useEffect, type RefObject } from "react";
import { useBooking, type Step } from "@/store/booking";

/** Marks a booking step as current while the section crosses mid-screen. */
export function useStep(ref: RefObject<HTMLElement | null>, step: Step) {
  const { dispatch } = useBooking();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && dispatch({ type: "step", step }), {
      rootMargin: "-48% 0px -48% 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, step, dispatch]);
}
