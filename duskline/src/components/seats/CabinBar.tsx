"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { CABINS, getCabin, type CabinId } from "@/lib/api";
import { usd } from "@/lib/format";
import { computeFare, useBooking } from "@/store/booking";
import { useOpenCounts } from "./Cutaway";
import { scrollToId } from "@/lib/scroll";

const ease = [0.22, 1, 0.36, 1] as const;

/** Bottom cabin selector (overview) and seat-mode control bar. */
export function CabinBar({
  hover,
  setHover,
  onEnter,
  onExit,
}: {
  hover: CabinId | null;
  setHover: (c: CabinId | null) => void;
  onEnter: (c: CabinId) => void;
  onExit: () => void;
}) {
  const { state } = useBooking();
  const counts = useOpenCounts(state.flight);
  const cabin = getCabin(state.activeCabin);
  const fare = computeFare(state);
  const seatsHere = state.selectedSeats.filter((s) => s.cabin === cabin.id);
  const label = state.selectedSeats.map((s) => s.id).join(", ");

  return (
    <div className="pointer-events-auto w-full max-w-[880px] px-3">
      <AnimatePresence mode="wait">
        {!state.seatMode ? (
          <motion.div
            key="overview"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 14 }}
            transition={{ duration: 0.45, ease }}
            className="glass grid grid-cols-2 gap-1 rounded-2xl p-1.5 sm:grid-cols-4"
            role="tablist"
            aria-label="Cabins"
          >
            {CABINS.map((c) => (
              <button
                key={c.id}
                role="tab"
                aria-selected={hover === c.id}
                onPointerEnter={(e) => e.pointerType === "mouse" && setHover(c.id)}
                onPointerLeave={() => setHover(null)}
                onClick={() => onEnter(c.id)}
                className={`rounded-xl px-3.5 py-2.5 text-left transition-colors duration-300 ${
                  hover === c.id ? "bg-white/[0.09]" : "hover:bg-white/[0.05]"
                }`}
              >
                <span className="eyebrow block text-[8.5px] text-ivory/45">
                  0{c.index} · {c.layout}
                </span>
                <span className="mt-0.5 block font-serif text-[21px] leading-tight">{c.name}</span>
                <span className="block font-mono text-[10.5px] text-champagne/90">
                  {c.id === "observatory" ? `$${usd(c.from)}` : `from $${usd(c.from)}`}
                  <span className="ml-2 text-ivory/35">{c.id === "observatory" ? "1 suite" : `${counts[c.id]} open`}</span>
                </span>
              </button>
            ))}
          </motion.div>
        ) : (
          <motion.div
            key="seat"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 14 }}
            transition={{ duration: 0.45, ease }}
            className="glass flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl p-2 pr-2.5"
          >
            <button onClick={onExit} className="btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[12px]">
              <ArrowLeft className="h-3.5 w-3.5" /> Whole plane
            </button>
            <div className="min-w-[110px]">
              <div className="eyebrow text-[8.5px] text-ember">
                Cabin 0{cabin.index} / 04 · {cabin.layout}
              </div>
              <div className="font-serif text-[22px] leading-tight">{cabin.name}</div>
            </div>
            <div className="hidden items-center gap-3 text-[11px] text-ivory/65 md:flex">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[3px] border border-[#d8cbb6] bg-[#f4ede2]" /> Open
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[3px] bg-[#1e2654] ring-1 ring-white/20" /> Taken
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[3px] bg-ember" /> Yours
              </span>
              <span className="font-mono text-ivory/45">
                {cabin.id === "observatory" ? "1 suite" : `${counts[cabin.id]} open`} · from ${usd(cabin.from)}
              </span>
            </div>
            <div className="ml-auto flex items-center gap-2">
              {state.selectedSeats.length > 0 ? (
                <button
                  onClick={() => scrollToId("board", 2)}
                  className="btn-ember inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-[12.5px] font-medium"
                >
                  {seatsHere.length ? "Continue" : "Keep"} · {label}
                  <span className="font-mono">${usd(fare.outbound)}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <span className="px-2 text-[11.5px] text-ivory/50">
                  {cabin.id === "observatory" ? "Tap the dome to hold it" : `Choose ${fare.pax > 1 ? `${fare.pax} seats` : "a seat"}`}
                </span>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function CabinTabs({ onEnter }: { onEnter: (c: CabinId) => void }) {
  const { state } = useBooking();
  return (
    <div className="glass pointer-events-auto flex items-center gap-0.5 rounded-full p-1" role="tablist" aria-label="Switch cabin">
      {CABINS.map((c) => {
        const on = state.activeCabin === c.id;
        return (
          <button
            key={c.id}
            role="tab"
            aria-selected={on}
            onClick={() => onEnter(c.id)}
            className={`relative rounded-full px-2.5 py-1.5 text-[11px] transition-colors sm:px-3 sm:text-[11.5px] duration-300 ${on ? "text-midnight" : "text-ivory/70 hover:text-ivory"}`}
          >
            {on && (
              <motion.span layoutId="cabin-tab" className="absolute inset-0 rounded-full bg-ivory" transition={{ duration: 0.45, ease }} />
            )}
            <span className="relative">{c.short}</span>
          </button>
        );
      })}
    </div>
  );
}
