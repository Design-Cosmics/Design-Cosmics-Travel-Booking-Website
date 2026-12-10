"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AIRPORTS, getAirport, getCabin, POETIC_CITY, type Airport } from "@/lib/api";
import { distanceKm } from "@/mock/airports";
import { getDestinationStory } from "@/mock/destinations";
import { duration, money } from "@/lib/format";
import { gsap, scrollToY } from "@/lib/scroll";
import { useIsoLayoutEffect, useMediaQuery } from "@/lib/hooks";
import { useBooking } from "@/store/booking";

const GlobeFallback = () => (
  <div className="absolute inset-0 grid place-items-center">
    <div className="aspect-square w-[62%] rounded-full bg-[radial-gradient(circle_at_68%_38%,#2a3558,#121a33_55%,#0b1020_72%)] shadow-[0_0_120px_20px_rgba(90,110,220,0.18)]" />
  </div>
);

const GlobeScene = dynamic(() => import("@/components/three/GlobeScene"), { ssr: false, loading: GlobeFallback });

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

const REF_KM = 7200; // BOM–LHR, the route the cabin "from" fares are quoted on

function blockMinutes(a: Airport, b: Airport) {
  return Math.round(((distanceKm(a, b) / 780) * 60 + 35) / 5) * 5;
}

function fromFare(a: Airport, b: Airport) {
  const km = distanceKm(a, b);
  const base = getCabin("economy").from;
  return Math.round((base * (0.42 + 0.58 * (km / REF_KM))) / 10) * 10;
}

// Minute clock shared by every reader; null on the server / prerender.
const subscribeClock = (cb: () => void) => {
  const id = window.setInterval(cb, 15_000);
  return () => window.clearInterval(id);
};
const clockSnapshot = () => Math.floor(Date.now() / 60_000);
const clockServer = () => null;

function localTime(minuteEpoch: number | null, utcOffset: number) {
  if (minuteEpoch === null) return "--:--";
  const mins = (((minuteEpoch + Math.round(utcOffset * 60)) % 1440) + 1440) % 1440;
  return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
}

/** Lazily true once the element comes within ~1 viewport; then tracks proximity. */
function useNear(ref: React.RefObject<HTMLElement | null>) {
  const [state, setState] = useState({ mounted: false, near: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => setState((s) => ({ mounted: s.mounted || e.isIntersecting, near: e.isIntersecting })),
      { rootMargin: "100% 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return state;
}

/* ------------------------------------------------------------------ */
/* Section                                                            */
/* ------------------------------------------------------------------ */

export function Destinations() {
  const section = useRef<HTMLElement>(null);
  const { state, dispatch } = useBooking();
  const { mounted, near } = useNear(section);
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const mobile = useMediaQuery("(max-width: 767px), (pointer: coarse)");
  const [picked, setPicked] = useState<string | null>(null);
  const selected = picked && picked !== state.origin ? picked : null;
  const origin = getAirport(state.origin);

  const column = useRef<HTMLDivElement>(null);
  // Hold the column at its current height while the list swaps for the panel,
  // so the page below doesn't jump when the section would otherwise shrink.
  const select = useCallback((code: string) => {
    const el = column.current;
    if (el && !el.style.minHeight) el.style.minHeight = `${el.offsetHeight}px`;
    setPicked((p) => (p === code ? p : code));
  }, []);

  useIsoLayoutEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from("[data-dest-reveal]", {
        opacity: 0,
        y: 36,
        duration: 1.3,
        stagger: 0.1,
        ease: "expo.out",
        scrollTrigger: { trigger: section.current, start: "top 70%" },
      });
    }, section);
    return () => ctx.revert();
  }, []);

  // Esc closes the panel.
  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPicked(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected]);

  const fly = (code: string) => {
    dispatch({ type: "route", destination: code });
    scrollToY(0);
  };

  const setOrigin = (code: string) => {
    if (code === state.destination) dispatch({ type: "route", origin: code, destination: state.origin });
    else dispatch({ type: "route", origin: code });
    setPicked(null);
  };

  const list = AIRPORTS.filter((a) => a.code !== state.origin);

  return (
    <section
      id="destinations"
      ref={section}
      aria-label="Destinations"
      className="relative overflow-hidden bg-ink text-ivory md:min-h-[max(100svh,820px)]"
    >
      {/* grading */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_70%_at_22%_50%,rgba(121,98,126,0.22),transparent_70%),radial-gradient(ellipse_50%_60%_at_95%_100%,rgba(217,133,96,0.12),transparent_70%)]" />

      {/* Globe — top on mobile, cropped off the left edge on desktop */}
      <div className="relative mx-auto aspect-square w-[110vw] max-w-none -translate-x-[5vw] md:absolute md:inset-y-0 md:left-[-20vw] md:aspect-auto md:w-[80vw] md:translate-x-0">
        {mounted ? (
          <Suspense fallback={<GlobeFallback />}>
            <GlobeScene
              active={near}
              origin={state.origin}
              selected={selected}
              onSelect={select}
              reduced={reduced}
              mobile={mobile}
            />
          </Suspense>
        ) : (
          <GlobeFallback />
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-ink to-transparent md:hidden" />
      </div>

      {/* Editorial column */}
      <div ref={column} className="relative z-10 px-5 pb-20 md:ml-[56%] md:flex md:min-h-[max(100svh,820px)] md:flex-col md:justify-center md:px-0 md:py-28 md:pr-[6vw]">
        <AnimatePresence mode="wait" initial={false}>
          {selected ? (
            <Panel
              key={selected}
              code={selected}
              origin={origin}
              onClose={() => setPicked(null)}
              onFly={() => fly(selected)}
              onSetOrigin={() => setOrigin(selected)}
              onTicket={state.destination === selected}
            />
          ) : (
            <motion.div
              key="index"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              transition={{ duration: reduced ? 0 : 0.6, ease: [0.22, 1, 0.36, 1] }}
            >
              <p data-dest-reveal className="eyebrow text-champagne/80">
                Destinations · {list.length} cities at dusk
              </p>
              <h2 data-dest-reveal className="mt-5 font-serif text-[clamp(44px,6.4vw,92px)] leading-[0.95] tracking-[-0.01em]">
                Every city, at its <em className="text-champagne">golden</em> hour.
              </h2>
              <p data-dest-reveal className="mt-6 max-w-md text-[15px] leading-relaxed text-ivory/60">
                We time every departure so you land as the light turns. Spin the globe, or choose a city — routes
                fan out from {POETIC_CITY[origin.code] ?? origin.city}.
              </p>

              <ul data-dest-reveal className="mt-10 max-w-xl border-t border-ivory/10" aria-label="Choose a destination">
                {list.map((a) => (
                  <li key={a.code} className="border-b border-ivory/10">
                    <button
                      onClick={() => select(a.code)}
                      className="group flex w-full items-baseline gap-4 py-3.5 text-left transition-colors duration-500 hover:text-champagne focus-visible:text-champagne focus-visible:outline-none"
                    >
                      <span className="w-10 font-mono text-[10px] tracking-[0.2em] text-ivory/40 group-hover:text-ember">
                        {a.code}
                      </span>
                      <span className="flex-1 font-serif text-[26px] leading-none md:text-[30px]">
                        {a.city}
                        {state.destination === a.code && (
                          <span className="ml-3 align-middle font-mono text-[9px] uppercase tracking-[0.22em] text-ember">
                            · on your ticket
                          </span>
                        )}
                      </span>
                      <span className="font-mono text-[10px] tracking-[0.16em] text-ivory/45">
                        {duration(blockMinutes(origin, a))}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 -translate-x-1 opacity-0 transition-all duration-500 group-hover:translate-x-0 group-hover:opacity-100" />
                    </button>
                  </li>
                ))}
              </ul>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Destination panel                                                  */
/* ------------------------------------------------------------------ */

function Panel({
  code,
  origin,
  onClose,
  onFly,
  onSetOrigin,
  onTicket,
}: {
  code: string;
  origin: Airport;
  onClose: () => void;
  onFly: () => void;
  onSetOrigin: () => void;
  onTicket: boolean;
}) {
  const dest = getAirport(code);
  const story = getDestinationStory(code);
  const minute = useSyncExternalStore(subscribeClock, clockSnapshot, clockServer);
  const km = Math.round(distanceKm(origin, dest));
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);

  const stagger = (i: number) => ({
    initial: { opacity: 0, y: 18 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: reduced ? 0 : 0.9, delay: reduced ? 0 : 0.12 + i * 0.07, ease: [0.22, 1, 0.36, 1] as const },
  });

  return (
    <motion.article
      initial={{ opacity: 0, x: 60 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 40 }}
      transition={{ duration: reduced ? 0 : 0.8, ease: [0.22, 1, 0.36, 1] }}
      aria-labelledby="dest-city"
      className="relative max-w-xl"
    >
      <div className="flex items-center justify-between">
        <button
          onClick={onClose}
          className="eyebrow inline-flex items-center gap-2 text-ivory/55 transition-colors hover:text-champagne"
        >
          <ArrowLeft className="h-3 w-3" /> All destinations
        </button>
        <button
          onClick={onClose}
          aria-label="Close destination"
          className="grid h-8 w-8 place-items-center rounded-full border border-ivory/15 text-ivory/60 transition-colors hover:border-champagne/50 hover:text-champagne"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <motion.p {...stagger(0)} className="eyebrow mt-10 text-champagne/80">
        {origin.code} → {dest.code} · {dest.name}
      </motion.p>
      <motion.h3
        {...stagger(1)}
        id="dest-city"
        ref={heading}
        tabIndex={-1}
        className="mt-3 font-serif text-[clamp(64px,9vw,136px)] leading-[0.86] tracking-[-0.02em] outline-none"
      >
        {dest.city}
      </motion.h3>
      {story && (
        <motion.p {...stagger(2)} className="mt-5 max-w-md font-serif text-[22px] italic leading-snug text-ivory/75">
          {story.line}
        </motion.p>
      )}

      <motion.dl {...stagger(3)} className="mt-10 grid grid-cols-3 gap-6 border-y border-ivory/10 py-6">
        <div>
          <dt className="font-mono text-[9.5px] uppercase tracking-[0.26em] text-ivory/45">Local time</dt>
          <dd className="mt-1.5 font-serif text-[30px] leading-none tabular-nums">{localTime(minute, dest.utcOffset)}</dd>
        </div>
        <div>
          <dt className="font-mono text-[9.5px] uppercase tracking-[0.26em] text-ivory/45">Flight</dt>
          <dd className="mt-1.5 font-serif text-[30px] leading-none">{duration(blockMinutes(origin, dest))}</dd>
          <dd className="mt-1 font-mono text-[9.5px] tracking-[0.16em] text-ivory/40">{km.toLocaleString("en-US")} km</dd>
        </div>
        <div>
          <dt className="font-mono text-[9.5px] uppercase tracking-[0.26em] text-ivory/45">Economy from</dt>
          <dd className="mt-1.5 font-serif text-[30px] leading-none text-champagne">{money(fromFare(origin, dest))}</dd>
          <dd className="mt-1 font-mono text-[9.5px] tracking-[0.16em] text-ivory/40">illustrative</dd>
        </div>
      </motion.dl>

      {story && (
        <motion.div {...stagger(4)} className="mt-8 grid gap-8 sm:grid-cols-[1fr_auto]">
          <div>
            <p className="eyebrow text-ivory/45">Evening rituals</p>
            <ol className="mt-3 space-y-2">
              {story.rituals.map((r, i) => (
                <li key={r} className="flex items-baseline gap-3 text-[15px] text-ivory/80">
                  <span className="font-mono text-[10px] text-ember">0{i + 1}</span>
                  {r}
                </li>
              ))}
            </ol>
          </div>
          <div className="sm:max-w-[190px]">
            <p className="eyebrow text-ivory/45">Best seat</p>
            <p className="mt-3 font-serif text-[22px] leading-none">
              {story.seat.side} · <span className="text-champagne">{story.seat.letters}</span>
            </p>
            <p className="mt-2 text-[12.5px] leading-snug text-ivory/50">{story.seat.why}.</p>
          </div>
        </motion.div>
      )}

      {story?.image && (
        <motion.div {...stagger(5)} className="relative mt-8 aspect-[16/7] overflow-hidden rounded-sm">
          <Image src={story.image} alt="" fill sizes="(min-width: 768px) 36vw, 90vw" className="object-cover" />
        </motion.div>
      )}

      <motion.div {...stagger(5)} className="mt-10 flex flex-wrap items-center gap-x-7 gap-y-4">
        <button onClick={onFly} className="btn-ember inline-flex items-center gap-3 rounded-full py-3 pl-6 pr-3 text-[14px] font-medium">
          {onTicket ? `Book ${dest.city}` : `Fly to ${dest.city}`}
          <span className="grid h-7 w-7 place-items-center rounded-full bg-ink/15">
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </button>
        <button
          onClick={onSetOrigin}
          className="text-[13px] text-ivory/55 underline decoration-ivory/20 underline-offset-4 transition-colors hover:text-champagne hover:decoration-champagne/60"
        >
          Set {dest.city} as origin
        </button>
      </motion.div>
    </motion.article>
  );
}
