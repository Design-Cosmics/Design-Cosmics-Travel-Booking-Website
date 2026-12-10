"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { BoardingPass } from "@/components/booking/BoardingPass";
import { HoloTilt } from "@/components/ui/HoloTilt";
import { getAirport, getCabin } from "@/lib/api";
import { weekdayDayMonth } from "@/lib/format";
import { scrollToY } from "@/lib/scroll";
import { useBooking } from "@/store/booking";

const ease = [0.22, 1, 0.36, 1] as const;

/**
 * The booking ends like a film: the screen falls from dusk into night, the
 * pass is "printed" up out of a slot, an ember seal is stamped and the
 * evening ahead is laid out as a timeline. Demo only — nothing is issued.
 */
export function ConfirmationFilm() {
  const { state, dispatch } = useBooking();
  const r = state.reservation;
  const [days, setDays] = useState<number | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- portal target exists only after mount
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!r) return;
    const dep = new Date(`${r.request.flight.date}T${r.request.flight.depart}:00`);
    const d = Math.max(0, Math.ceil((dep.getTime() - Date.now()) / 86_400_000));
    const id = window.setTimeout(() => setDays(d), 0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") dispatch({ type: "reservation", reservation: null });
    };
    window.addEventListener("keydown", onKey);
    document.documentElement.style.overflow = "hidden";
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = "";
    };
  }, [r, dispatch]);

  const close = () => dispatch({ type: "reservation", reservation: null });

  if (!mounted) return null;
  const f = r?.request.flight;
  const from = f ? getAirport(f.origin) : null;
  const to = f ? getAirport(f.destination) : null;

  return createPortal(
    <AnimatePresence>
      {r && f && from && to && (
        <motion.div
          key={r.reference}
          role="dialog"
          aria-modal="true"
          aria-label="Booking confirmed"
          className="fixed inset-0 z-[90] overflow-y-auto"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.6 } }}
        >
          {/* Dusk falls into night behind the pass. */}
          <motion.div
            className="fixed inset-0"
            initial={{ background: "linear-gradient(180deg,#3b2f5c 0%,#b8607a 55%,#f0a070 100%)" }}
            animate={{ background: "linear-gradient(180deg,#05070f 0%,#10172b 55%,#2a1f3d 100%)" }}
            transition={{ duration: 3.2, ease: "easeInOut" }}
          />
          <Stars />
          <div className="relative mx-auto flex min-h-full max-w-5xl flex-col items-center px-5 py-20 text-center">
            <button onClick={close} aria-label="Close" className="absolute right-5 top-5 grid h-10 w-10 place-items-center rounded-full border border-white/15 text-ivory/70 hover:text-ivory">
              <X className="h-4 w-4" />
            </button>

            <motion.p className="eyebrow text-champagne" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4, duration: 0.8, ease }}>
              Demo reservation · {r.reference}
            </motion.p>
            <motion.h2
              className="mt-4 font-serif text-[clamp(56px,8vw,120px)] leading-[0.88] tracking-[-0.02em]"
              initial={{ opacity: 0, y: 30, filter: "blur(12px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{ delay: 0.6, duration: 1.2, ease }}
            >
              See you <span className="italic text-champagne">at dusk.</span>
            </motion.h2>
            {days !== null && (
              <motion.p className="mt-4 font-mono text-[11px] uppercase tracking-[0.3em] text-ivory/55" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2 }}>
                {days === 0 ? "Doors close tonight" : `Doors close in ${days} day${days === 1 ? "" : "s"}`} · {weekdayDayMonth(f.date)}
              </motion.p>
            )}

            {/* Printed pass: rises out of a slot, then gets stamped. */}
            <div className="relative mt-12 w-full max-w-[680px]">
              <div className="mx-auto h-[3px] w-[92%] rounded-full bg-black/60 shadow-[0_0_20px_rgba(0,0,0,0.6)]" />
              <div className="overflow-hidden pb-6 pt-1">
                <motion.div initial={{ y: "-105%" }} animate={{ y: 0 }} transition={{ delay: 1.0, duration: 1.8, ease: [0.65, 0, 0.35, 1] }}>
                  <HoloTilt className="mx-auto max-w-fit rounded-2xl" max={8}>
                    <BoardingPass
                      flight={f}
                      cabin={getCabin(r.request.seats[0].cabin)}
                      seats={r.request.seats}
                      passenger={`${r.request.passengers[0].firstName} ${r.request.passengers[0].lastName.slice(0, 1)}.`}
                      price={r.request.total}
                    />
                  </HoloTilt>
                </motion.div>
              </div>
              <motion.div
                aria-hidden
                className="pointer-events-none absolute -right-2 top-8 grid h-28 w-28 place-items-center rounded-full border-2 border-ember/80 text-ember md:-right-10"
                initial={{ opacity: 0, scale: 2.4, rotate: -30 }}
                animate={{ opacity: 0.92, scale: 1, rotate: -14 }}
                transition={{ delay: 2.9, duration: 0.35, ease: [0.5, 0, 0.75, 0] }}
              >
                <div className="grid h-[92px] w-[92px] place-items-center rounded-full border border-dashed border-ember/70">
                  <span className="font-mono text-[10px] uppercase leading-tight tracking-[0.2em]">
                    Held
                    <br />
                    <span className="font-serif text-2xl normal-case italic tracking-normal">for you</span>
                  </span>
                </div>
              </motion.div>
            </div>

            {/* The evening ahead. */}
            <motion.ol
              className="mt-10 grid w-full max-w-3xl grid-cols-2 gap-y-6 border-t border-white/10 pt-8 text-left md:grid-cols-4"
              initial="hidden"
              animate="show"
              variants={{ show: { transition: { staggerChildren: 0.12, delayChildren: 3.2 } } }}
            >
              {[
                ["Boarding", f.boards, `Gate ${f.gate} · ${from.city}`],
                ["Sunset", f.sunset, "From your window"],
                ["Departs", f.depart, `${f.number} · ${from.code}`],
                ["Arrives", f.arrive + (f.arriveDayOffset ? ` +${f.arriveDayOffset}` : ""), `${to.city} · ${to.code}`],
              ].map(([k, v, s]) => (
                <motion.li key={k} variants={{ hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0, transition: { duration: 0.8, ease } } }}>
                  <p className="font-mono text-[9.5px] uppercase tracking-[0.28em] text-ivory/45">{k}</p>
                  <p className="mt-1 font-serif text-3xl">{v}</p>
                  <p className="mt-1 text-[12px] text-ivory/55">{s}</p>
                </motion.li>
              ))}
            </motion.ol>

            <motion.div className="mt-10 flex flex-col items-center gap-5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 3.8, duration: 0.8 }}>
              <p className="max-w-xl text-[12px] leading-relaxed text-ivory/50">
                This confirmation comes from the demo booking service: no ticket has been issued and nothing was charged. Look it up again from
                &ldquo;Manage booking&rdquo; with reference <span className="font-mono text-ivory">{r.reference}</span>.
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                <button onClick={close} className="btn-ember rounded-full px-6 py-3 text-[13px] font-medium">
                  Done
                </button>
                <button
                  onClick={() => {
                    close();
                    dispatch({ type: "setSeats", seats: [] });
                    scrollToY(0, 2.4);
                  }}
                  className="btn-ghost rounded-full px-6 py-3 text-[13px]"
                >
                  Plan another evening
                </button>
              </div>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

/** Stars that come out as the dusk gradient fades to night. */
function Stars() {
  const stars = Array.from({ length: 70 }, (_, i) => {
    const a = Math.sin(i * 127.1) * 43758.5453;
    const b = Math.sin(i * 311.7) * 24634.6345;
    return { x: (a - Math.floor(a)) * 100, y: (b - Math.floor(b)) * 70, s: i % 7 === 0 ? 2 : 1, d: 1.6 + (i % 10) * 0.12 };
  });
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0">
      {stars.map((st, i) => (
        <motion.span
          key={i}
          className="absolute rounded-full bg-ivory"
          style={{ left: `${st.x}%`, top: `${st.y}%`, width: st.s, height: st.s }}
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 0.9, 0.5, 0.9] }}
          transition={{ delay: st.d, duration: 4, repeat: Infinity, repeatType: "reverse" }}
        />
      ))}
    </div>
  );
}
