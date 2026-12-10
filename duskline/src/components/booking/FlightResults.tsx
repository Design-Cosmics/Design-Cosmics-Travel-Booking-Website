"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Sunset, X } from "lucide-react";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { getAirport, getCabin, type Flight } from "@/lib/api";
import { duration, money, weekdayDayMonth } from "@/lib/format";
import { useBooking } from "@/store/booking";
import { scrollToJourney } from "@/lib/scroll";

export function FlightResults({ flights, onClose }: { flights: Flight[] | null; onClose: () => void }) {
  const { state, dispatch } = useBooking();
  const open = flights !== null;
  const cabin = getCabin(state.cabinClass);

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);

  async function choose(f: Flight) {
    dispatch({ type: "flight", flight: f });
    dispatch({ type: "cabinClass", cabin: state.cabinClass });
    onClose();
    await scrollToJourney(0.8, 2.4);
    dispatch({ type: "seatMode", on: true, cabin: state.cabinClass });
  }

  const o = getAirport(state.origin);
  const d = getAirport(state.destination);

  if (typeof document === "undefined") return null;
  // Portalled: the hero is transformed by GSAP, which would trap `fixed`.
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[70]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button aria-label="Close results" onClick={onClose} className="absolute inset-0 bg-ink/50 backdrop-blur-sm" />
          <motion.aside
            role="dialog"
            aria-label="Evening departures"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="glass absolute inset-y-0 right-0 flex w-full max-w-[460px] flex-col rounded-none border-y-0 border-r-0 p-6 md:p-8"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="eyebrow text-ember">Evening departures</p>
                <h2 className="mt-3 font-serif text-4xl leading-none">
                  {o.city} <span className="italic text-champagne">to</span> {d.city}
                </h2>
                <p className="mt-2 text-sm text-ivory/55">
                  {weekdayDayMonth(state.departDate)} · {cabin.name}
                </p>
              </div>
              <button onClick={onClose} aria-label="Close" className="rounded-full p-2 hover:bg-white/10">
                <X className="h-4 w-4" />
              </button>
            </div>

            <ul className="mt-8 space-y-3">
              {flights!.length === 0 && (
                <li className="rounded-xl border border-white/10 p-5 text-sm text-ivory/60">
                  Choose two different cities to see Duskline evenings.
                </li>
              )}
              {flights!.map((f, i) => {
                const fare = Math.round((cabin.from * f.fareFactor) / 5) * 5;
                return (
                  <motion.li
                    key={f.id}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.25 + i * 0.08, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <button
                      onClick={() => choose(f)}
                      className="group w-full rounded-xl border border-white/10 bg-white/[0.03] p-4 text-left transition-colors duration-300 hover:border-champagne/40 hover:bg-white/[0.06]"
                    >
                      <div className="flex items-baseline justify-between">
                        <span className="font-serif text-3xl">{f.depart}</span>
                        <span className="flex-1 px-3">
                          <span className="block h-px bg-gradient-to-r from-transparent via-ivory/30 to-transparent" />
                          <span className="mt-1 block text-center font-mono text-[10px] text-ivory/45">{duration(f.durationMin)}</span>
                        </span>
                        <span className="font-serif text-3xl">
                          {f.arrive}
                          {f.arriveDayOffset > 0 && <sup className="ml-0.5 font-mono text-[10px] text-ember">+{f.arriveDayOffset}</sup>}
                        </span>
                      </div>
                      <div className="mt-3 flex items-center justify-between text-[12px] text-ivory/55">
                        <span className="font-mono">{f.number}</span>
                        <span className="inline-flex items-center gap-1.5">
                          <Sunset className="h-3.5 w-3.5 text-ember" /> sunset {f.sunset}
                        </span>
                        <span className="inline-flex items-center gap-1 text-ivory">
                          from <span className="font-mono text-champagne">{money(fare)}</span>
                          <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1" />
                        </span>
                      </div>
                    </button>
                  </motion.li>
                );
              })}
            </ul>
            <p className="mt-auto pt-6 text-[11px] leading-relaxed text-ivory/40">
              Schedules and fares are generated demo data. Selecting a flight takes you to the cabin map to choose your seat.
            </p>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
