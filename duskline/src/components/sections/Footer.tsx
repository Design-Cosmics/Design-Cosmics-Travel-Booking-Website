"use client";

import { Logo } from "@/components/chrome/Header";
import { scrollToId, scrollToY } from "@/lib/scroll";

export function Footer() {
  return (
    <footer className="relative overflow-hidden bg-midnight px-5 pb-10 pt-28 md:px-[6vw]">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-champagne/40 to-transparent" />
      <div className="pointer-events-none absolute -bottom-40 left-1/2 h-80 w-[80vw] -translate-x-1/2 rounded-[50%] bg-ember/15 blur-[120px]" />
      <div className="relative grid gap-12 md:grid-cols-12">
        <div className="md:col-span-7">
          <h2 className="font-serif text-[clamp(56px,9vw,150px)] leading-[0.85] tracking-[-0.02em]">
            Leave at <span className="italic text-champagne">dusk.</span>
          </h2>
          <button onClick={() => scrollToY(0, 2.6)} className="btn-ember mt-10 rounded-full px-6 py-3 text-[13px] font-medium">
            Pick your window
          </button>
        </div>
        <nav className="grid grid-cols-2 gap-8 text-[13px] md:col-span-5" aria-label="Footer">
          <ul className="space-y-3 text-ivory/70">
            <li className="eyebrow text-[9px] text-ivory/40">Fly</li>
            <li><button className="hover:text-ivory" onClick={() => scrollToId("cabins")}>Cabins</button></li>
            <li><button className="hover:text-ivory" onClick={() => scrollToId("observatory")}>The Observatory</button></li>
            <li><button className="hover:text-ivory" onClick={() => scrollToId("interiors")}>Interiors</button></li>
          </ul>
          <ul className="space-y-3 text-ivory/70">
            <li className="eyebrow text-[9px] text-ivory/40">Trip</li>
            <li><button className="hover:text-ivory" onClick={() => scrollToId("journey")}>Find a flight</button></li>
            <li><button className="hover:text-ivory" onClick={() => scrollToId("board")}>Your booking</button></li>
          </ul>
        </nav>
      </div>
      <div className="relative mt-24 flex flex-col justify-between gap-4 border-t border-white/10 pt-6 text-[11px] text-ivory/40 md:flex-row">
        <Logo className="opacity-70" />
        <p>Duskline is a design concept. Schedules, fares and reservations on this site are demonstration data.</p>
      </div>
    </footer>
  );
}
