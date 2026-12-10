"use client";

import { motion } from "framer-motion";
import { useBooking, type Step } from "@/store/booking";
import { scrollToId, scrollToJourney } from "@/lib/scroll";

const STEPS: { n: Step; label: string; go: () => void }[] = [
  { n: 1, label: "Flight", go: () => scrollToJourney(0) },
  { n: 2, label: "Cabin", go: () => scrollToJourney(0.8) },
  { n: 3, label: "Seat", go: () => scrollToJourney(0.8) },
  { n: 4, label: "Board", go: () => scrollToId("board") },
];

export function StepIndicator() {
  const { state, dispatch } = useBooking();
  return (
    <nav
      aria-label="Booking progress"
      className="glass fixed bottom-4 right-4 z-40 hidden items-center gap-0.5 rounded-full p-1 lg:flex"
    >
      {STEPS.map((s) => {
        const on = state.step === s.n;
        return (
          <button
            key={s.n}
            aria-current={on ? "step" : undefined}
            onClick={() => {
              s.go();
              if (s.n === 3) setTimeout(() => dispatch({ type: "seatMode", on: true }), 1900);
            }}
            className={`relative rounded-full px-2.5 py-1 text-[10.5px] transition-colors duration-300 ${on ? "text-ivory" : "text-ivory/45 hover:text-ivory/80"}`}
          >
            {on && <motion.span layoutId="step-pill" className="absolute inset-0 rounded-full bg-white/[0.12]" transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} />}
            <span className="relative">
              <span className="mr-1 font-mono text-[9px] text-ivory/45">0{s.n}</span>
              {s.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
