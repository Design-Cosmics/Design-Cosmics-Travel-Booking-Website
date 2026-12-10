"use client";

import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ChevronDown, ChevronUp } from "lucide-react";
import { Suspense, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { CABINS, getCabin, type CabinId } from "@/lib/api";
import { usd } from "@/lib/format";
import { gsap, ScrollTrigger, scrollToJourney, scrollToY } from "@/lib/scroll";
import { useInView, useIsoLayoutEffect, useMediaQuery } from "@/lib/hooks";
import { useBooking } from "@/store/booking";

const StageFallback = () => (
  <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_45%,#3a2630_0%,#16121c_55%,#0b0a12_100%)]" />
);

const CabinScene = dynamic(() => import("@/components/three/CabinScene"), { ssr: false, loading: StageFallback });

const FACTS: Record<CabinId, [string, string][]> = {
  economy: [["Layout", "3-3-3"], ["Pitch", "31″"], ["Width", "18.4″"], ["Screen", "13″"]],
  premium: [["Layout", "2-3-2"], ["Pitch", "38″"], ["Recline", "8″"], ["Width", "20.5″"]],
  first: [["Layout", "1-2-1"], ["Bed", "80″"], ["Walls", "1.45 m"], ["Door", "Closing"]],
  observatory: [["Deck", "Upper"], ["Dome", "6.2 m"], ["Guests", "2"], ["Per flight", "One"]],
};

/** How many rows the camera passes on its walk (for the row read-out). */
const WALK_ROWS: Record<CabinId, number> = { economy: 13, premium: 7, first: 3, observatory: 0 };

const FADE_MS = 420;

function useChooseCabin() {
  const { dispatch } = useBooking();
  return async (id: CabinId) => {
    dispatch({ type: "activeCabin", cabin: id });
    await scrollToJourney(0.8, 2.2);
    dispatch({ type: "seatMode", on: true, cabin: id });
  };
}

/**
 * "Step inside." — a first-person walk down each Duskline cabin.
 * The stage pins for ~2 viewports; scrolling (or dragging / the arrow
 * buttons) dollies down the aisle, the pointer looks around, the tabs cut
 * between cabins through warm black.
 */
export function CabinWalk() {
  const root = useRef<HTMLElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const rowLabel = useRef<HTMLSpanElement>(null);
  const progress = useRef(0);
  const nudge = useRef(0);
  const look = useRef({ x: 0, y: 0 });
  const drag = useRef<{ y: number; n: number } | null>(null);
  const timers = useRef<number[]>([]);

  const [selected, setSelected] = useState<CabinId>("economy");
  const [shown, setShown] = useState<CabinId>("economy");
  const [fading, setFading] = useState(false);
  const shownRef = useRef<CabinId>("economy");

  const inView = useInView(root, "100% 0px 100% 0px");
  // Mount the 3D cabin once it first comes near and keep it (paused when away):
  // tearing the canvas down drops drei's Html hotspot roots mid-render.
  const [seen, setSeen] = useState(false);
  if (inView && !seen) setSeen(true);
  const mobile = useMediaQuery("(max-width: 767px)");
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const choose = useChooseCabin();
  const cabin = getCabin(selected);

  const paint = () => {
    const p = Math.min(1, Math.max(0, progress.current + nudge.current));
    if (bar.current) bar.current.style.transform = `scaleY(${p.toFixed(4)})`;
    if (rowLabel.current) {
      const c = getCabin(shownRef.current);
      rowLabel.current.textContent =
        c.id === "observatory" ? (p < 0.5 ? "Lounge" : "Under the dome") : `Row ${c.rows[0] + Math.round(p * WALK_ROWS[c.id])}`;
    }
  };

  useIsoLayoutEffect(() => {
    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: root.current,
        start: "top top",
        end: "bottom bottom",
        onUpdate(self) {
          progress.current = self.progress;
          nudge.current = Math.min(1 - self.progress, Math.max(-self.progress, nudge.current));
          paint();
        },
      });
      gsap.fromTo(
        "[data-reveal]",
        { opacity: 0, y: 28 },
        {
          opacity: 1,
          y: 0,
          stagger: 0.06,
          ease: "power2.out",
          scrollTrigger: { trigger: root.current, start: "top 75%", end: "top 10%", scrub: 0.8 },
        }
      );
    }, root);
    return () => ctx.revert();
  }, []);

  useEffect(() => {
    const t = timers.current;
    return () => t.forEach((id) => window.clearTimeout(id));
  }, []);

  const switchTo = (id: CabinId) => {
    if (id === selected) return;
    setSelected(id);
    const ms = reduced ? 0 : FADE_MS;
    setFading(true);
    timers.current.push(
      window.setTimeout(() => {
        setShown(id);
        shownRef.current = id;
        nudge.current = 0;
        paint();
        timers.current.push(window.setTimeout(() => setFading(false), reduced ? 0 : 160));
      }, ms)
    );
  };

  /** Arrow buttons step the page scroll through the pinned section. */
  const step = (dir: 1 | -1) => {
    const el = root.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const span = el.offsetHeight - window.innerHeight;
    const p = Math.min(1, Math.max(0, progress.current + dir * 0.25));
    nudge.current = 0;
    scrollToY(top + span * p, 1.1);
  };

  const onPointerMove = (e: RPointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    look.current = { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: ((e.clientY - r.top) / r.height) * 2 - 1 };
    if (drag.current) {
      const n = drag.current.n + ((drag.current.y - e.clientY) / r.height) * 0.9;
      nudge.current = Math.min(1 - progress.current, Math.max(-progress.current, n));
      paint();
    }
  };
  const onPointerDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || (e.target as HTMLElement).closest("button,a")) return;
    drag.current = { y: e.clientY, n: nudge.current };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const endDrag = () => {
    drag.current = null;
  };

  return (
    <section id="walkthrough" ref={root} className="relative h-[280vh] bg-ink" aria-label="Cabin walkthrough">
      <div
        className="sticky top-0 h-svh cursor-grab touch-pan-y select-none overflow-hidden active:cursor-grabbing"
        onPointerMove={onPointerMove}
        onPointerDown={onPointerDown}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={() => {
          look.current = { x: 0, y: 0 };
        }}
      >
        <div className="absolute inset-0">
          {seen ? (
            <Suspense fallback={<StageFallback />}>
              <CabinScene cabin={shown} progress={progress} nudge={nudge} look={look} active={inView} mobile={mobile} reduced={reduced} />
            </Suspense>
          ) : (
            <StageFallback />
          )}
        </div>

        {/* grading for legibility + warm-black cut between cabins */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[38%] bg-[linear-gradient(180deg,rgba(11,10,18,0.85),rgba(11,10,18,0))]" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[46%] bg-[linear-gradient(0deg,rgba(11,10,18,0.92),rgba(11,10,18,0))]" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_50%,transparent_55%,rgba(8,6,10,0.55)_100%)]" />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 z-30 bg-[#130c09] transition-opacity ease-[cubic-bezier(0.65,0,0.35,1)]"
          style={{ opacity: fading ? 1 : 0, transitionDuration: `${reduced ? 0 : FADE_MS}ms` }}
        />

        {/* top: headline + cabin tabs */}
        <div className="pointer-events-none relative z-20 flex flex-col gap-6 px-6 pt-[13vh] md:flex-row md:items-start md:justify-between md:px-[6vw] md:pt-[14vh]">
          <div>
            <p data-reveal className="eyebrow text-champagne/85">The walkthrough · Four cabins</p>
            <h2 data-reveal className="mt-3 font-serif text-[clamp(56px,8.5vw,128px)] leading-[0.86] tracking-[-0.02em] text-ivory">
              Step <em className="text-champagne">inside.</em>
            </h2>
          </div>
          <div data-reveal role="tablist" aria-label="Choose a cabin" className="pointer-events-auto -mx-1 flex gap-1 overflow-x-auto pb-1 md:mt-3">
            {CABINS.map((c) => {
              const on = c.id === selected;
              return (
                <button
                  key={c.id}
                  role="tab"
                  aria-selected={on}
                  onClick={() => switchTo(c.id)}
                  className={`relative shrink-0 px-3 py-2 text-left transition-colors duration-500 ${on ? "text-ivory" : "text-ivory/45 hover:text-ivory/80"}`}
                >
                  <span className="block font-mono text-[9px] tracking-[0.26em] text-champagne/70">0{c.index}</span>
                  <span className="mt-0.5 block whitespace-nowrap font-serif text-[19px] leading-none md:text-[21px]">{c.name}</span>
                  {on && (
                    <motion.span
                      layoutId="walk-tab"
                      className="absolute inset-x-3 -bottom-0.5 h-px bg-champagne"
                      transition={{ type: "spring", stiffness: 300, damping: 34 }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* bottom-left: cabin card */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 px-6 pb-[8vh] md:px-[6vw] md:pb-[9vh]">
          <AnimatePresence mode="wait">
            <motion.div
              key={selected}
              initial={reduced ? false : { opacity: 0, y: 18, filter: "blur(8px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={reduced ? undefined : { opacity: 0, y: -10, filter: "blur(6px)" }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="max-w-[560px]"
            >
              <p className="eyebrow text-champagne/85">
                Cabin 0{cabin.index} / 04 · {cabin.layout} · from ${usd(cabin.from)}
              </p>
              <h3 className="mt-2 font-serif text-[clamp(40px,5vw,68px)] leading-[0.9] text-ivory">{cabin.name}</h3>
              <p className="mt-3 hidden max-w-[440px] text-[14px] leading-relaxed text-ivory/65 sm:block">{cabin.blurb}</p>
              <dl className="mt-5 flex flex-wrap gap-x-7 gap-y-3">
                {FACTS[selected].map(([k, v]) => (
                  <div key={k}>
                    <dt className="font-mono text-[9px] uppercase tracking-[0.28em] text-ivory/40">{k}</dt>
                    <dd className="mt-1 font-mono text-[13px] uppercase tracking-[0.12em] text-ivory/90">{v}</dd>
                  </div>
                ))}
              </dl>
              <button
                onClick={() => choose(selected)}
                className="group pointer-events-auto mt-6 inline-flex items-center gap-3 rounded-full border border-champagne/35 bg-ink/40 py-2.5 pl-5 pr-2.5 text-[13px] text-ivory backdrop-blur-md transition-colors duration-500 hover:border-ember hover:bg-ember/15"
              >
                Choose a seat in {cabin.name}
                <span className="grid h-7 w-7 place-items-center rounded-full bg-champagne/90 text-ink transition-transform duration-500 group-hover:translate-x-0.5 group-hover:bg-ember">
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </button>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* right: walk control */}
        <div className="absolute bottom-[9vh] right-5 z-20 flex flex-col items-center gap-3 md:right-[3.2vw]">
          <button
            type="button"
            onClick={() => step(1)}
            aria-label="Walk forward up the aisle"
            className="grid h-9 w-9 place-items-center rounded-full border border-ivory/20 bg-ink/40 text-ivory/80 backdrop-blur-md transition-colors hover:border-champagne hover:text-champagne"
          >
            <ChevronUp className="h-4 w-4" />
          </button>
          <div className="relative h-24 w-px bg-ivory/15">
            <div ref={bar} className="absolute inset-0 origin-bottom bg-champagne" style={{ transform: "scaleY(0)" }} />
          </div>
          <button
            type="button"
            onClick={() => step(-1)}
            aria-label="Walk back down the aisle"
            className="grid h-9 w-9 place-items-center rounded-full border border-ivory/20 bg-ink/40 text-ivory/80 backdrop-blur-md transition-colors hover:border-champagne hover:text-champagne"
          >
            <ChevronDown className="h-4 w-4" />
          </button>
          <span ref={rowLabel} className="font-mono text-[9px] uppercase tracking-[0.26em] text-ivory/55 [writing-mode:vertical-rl]">
            Row 30
          </span>
        </div>

        <p className="pointer-events-none absolute bottom-4 left-1/2 z-20 hidden -translate-x-1/2 font-mono text-[9px] uppercase tracking-[0.3em] text-ivory/35 md:block">
          Scroll or drag to walk · move to look around · tap the lights
        </p>
      </div>
    </section>
  );
}
