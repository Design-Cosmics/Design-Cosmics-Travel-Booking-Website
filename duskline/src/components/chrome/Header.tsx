"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { scrollToId, scrollToY } from "@/lib/scroll";
import { useBooking } from "@/store/booking";
import { dayMonth, weekdayDayMonth } from "@/lib/format";
import { ManageBooking } from "./ManageBooking";
import { RoutesMenu } from "./RoutesMenu";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <svg viewBox="0 0 24 24" className="h-4 w-4 text-ember" aria-hidden>
        <path d="M12 0c.6 6.6 5.4 11.4 12 12-6.6.6-11.4 5.4-12 12-.6-6.6-5.4-11.4-12-12C6.6 11.4 11.4 6.6 12 0Z" fill="currentColor" />
      </svg>
      <span className="font-serif text-[24px] leading-none tracking-tight">Duskline</span>
    </span>
  );
}

export function Header() {
  const { state } = useBooking();
  const [menu, setMenu] = useState(false);
  const [manage, setManage] = useState(false);
  const [routes, setRoutes] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  const links: { label: string; action: () => void }[] = [
    { label: "The Journey", action: () => scrollToId("the-journey") },
    { label: "Cabins", action: () => scrollToId("cabins") },
    { label: "The Observatory", action: () => scrollToId("observatory") },
    { label: "Destinations", action: () => scrollToId("destinations") },
    { label: "Evening routes", action: () => setRoutes(true) },
    { label: "Manage booking", action: () => setManage(true) },
  ];

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-50">
        <div
          className={`flex items-center justify-between px-5 py-4 transition-[background-color,backdrop-filter] duration-500 md:px-[2.2vw] ${
            scrolled ? "bg-midnight/30 backdrop-blur-md" : ""
          }`}
        >
          <div className="flex items-center gap-10">
            <button onClick={() => scrollToY(0)} aria-label="Duskline, back to top">
              <Logo />
            </button>
            <nav className="hidden items-center gap-7 md:flex" aria-label="Primary">
              {links.map((l) => (
                <button
                  key={l.label}
                  onClick={l.action}
                  className="group relative text-[12.5px] text-ivory/75 transition-colors duration-300 hover:text-ivory"
                >
                  {l.label}
                  <span className="absolute -bottom-1 left-0 h-px w-full origin-left scale-x-0 bg-champagne transition-transform duration-500 ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-x-100" />
                </button>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => scrollToId("board")}
              className="glass hidden items-center gap-3 rounded-full px-4 py-1.5 font-mono text-[10.5px] tracking-wider sm:inline-flex"
              aria-label={`Your trip: ${state.origin} to ${state.destination}, ${weekdayDayMonth(state.departDate)} at ${state.flight.depart}`}
            >
              <span className="text-ivory">{state.origin}</span>
              <span className="relative h-px w-7 bg-ivory/40">
                <span className="absolute -right-0.5 -top-[3px] h-[7px] w-[7px] rounded-full bg-ember" />
              </span>
              <span className="text-ivory">{state.destination}</span>
              <span className="h-3 w-px bg-ivory/20" />
              <span className="text-ivory/55">
                {weekdayDayMonth(state.departDate).split(" ")[0]} {dayMonth(state.departDate)} · {state.flight.depart}
              </span>
            </button>
            <button
              onClick={() => setMenu(true)}
              className="btn-ghost grid h-9 w-9 place-items-center rounded-full md:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {menu && (
          <motion.div
            className="fixed inset-0 z-[60] flex flex-col bg-midnight/95 px-6 py-5 backdrop-blur-xl md:hidden"
            initial={{ clipPath: "inset(0 0 100% 0)" }}
            animate={{ clipPath: "inset(0 0 0% 0)" }}
            exit={{ clipPath: "inset(0 0 100% 0)" }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            role="dialog"
            aria-label="Menu"
          >
            <div className="flex items-center justify-between">
              <Logo />
              <button onClick={() => setMenu(false)} aria-label="Close menu" className="btn-ghost grid h-9 w-9 place-items-center rounded-full">
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="mt-16 flex flex-col gap-5">
              {links.map((l, i) => (
                <motion.button
                  key={l.label}
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 + i * 0.07, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                  onClick={() => {
                    setMenu(false);
                    l.action();
                  }}
                  className="text-left font-serif text-5xl"
                >
                  {l.label}
                </motion.button>
              ))}
            </nav>
            <p className="mt-auto font-mono text-[11px] text-ivory/45">
              {state.origin} → {state.destination} · {weekdayDayMonth(state.departDate)} · {state.flight.depart}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      <ManageBooking open={manage} onClose={() => setManage(false)} />
      <RoutesMenu open={routes} onClose={() => setRoutes(false)} />
    </>
  );
}
