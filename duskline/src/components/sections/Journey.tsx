"use client";

import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Mouse } from "lucide-react";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { SplitText } from "gsap/SplitText";
import { SearchPanel } from "@/components/booking/SearchPanel";
import { CutawayOverlay, CabinHoverCard } from "@/components/seats/CutawayOverlay";
import { CabinBar, CabinTabs } from "@/components/seats/CabinBar";
import { SeatStage } from "@/components/seats/SeatStage";
import { getAirport, POETIC_CITY, type CabinId } from "@/lib/api";
import { journey, PHASE } from "@/lib/journey";
import { gsap, scrollToJourney } from "@/lib/scroll";
import { useInView, useIsoLayoutEffect } from "@/lib/hooks";
import { useBooking } from "@/store/booking";

gsap.registerPlugin(SplitText);

const SkyFallback = () => <div className="absolute inset-0 bg-gradient-to-b from-[#1b2146] via-[#5b4670] to-[#d98a6c]" />;

const FlightScene = dynamic(() => import("@/components/three/FlightScene"), { ssr: false, loading: SkyFallback });

type Phase = "hero" | "show" | "cabins";

export function Journey() {
  const section = useRef<HTMLElement>(null);
  const { state, dispatch } = useBooking();
  const inView = useInView(section, "200px");
  const [hover, setHover] = useState<CabinId | null>(null);
  const [phase, setPhase] = useState<Phase>("hero");
  const phaseRef = useRef<Phase>("hero");
  const seatModeRef = useRef(false);

  useEffect(() => {
    journey.seatMode = state.seatMode;
    journey.focusCabin = state.activeCabin;
    seatModeRef.current = state.seatMode;
  }, [state.seatMode, state.activeCabin]);

  useEffect(() => {
    if (!inView) return;
    dispatch({ type: "step", step: state.seatMode ? 3 : phase === "cabins" ? 2 : 1 });
  }, [phase, state.seatMode, inView, dispatch]);

  useIsoLayoutEffect(() => {
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: section.current,
          start: "top top",
          end: "bottom bottom",
          scrub: 0.8,
          onUpdate(self) {
            const p = self.progress;
            journey.progress = p;
            const next: Phase = p < 0.18 ? "hero" : p < PHASE.overhead ? "show" : "cabins";
            if (next !== phaseRef.current) {
              phaseRef.current = next;
              setPhase(next);
            }
            if (p < 0.58 && seatModeRef.current) dispatch({ type: "seatMode", on: false });
          },
        },
      });
      tl.to("[data-hero]", { opacity: 0, y: -70, filter: "blur(8px)", duration: 0.12, ease: "power1.in" }, 0.03)
        .fromTo("[data-cap1]", { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.06, ease: "power2.out" }, 0.19)
        .to("[data-cap1]", { opacity: 0, y: -30, duration: 0.06 }, 0.33)
        .fromTo("[data-cap2]", { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.06, ease: "power2.out" }, 0.42)
        .to("[data-cap2]", { opacity: 0, y: -30, duration: 0.06 }, 0.56)
        .fromTo("[data-cabinui]", { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.08 }, 0.66)
        .to({}, { duration: 0.26 }, 0.74);

      // Intro: headline rises out of a mask, then the panel settles.
      document.fonts?.ready.then(() => {
        const split = SplitText.create("[data-headline]", { type: "lines,words", mask: "lines" });
        gsap.from(split.words, { yPercent: 110, duration: 1.4, stagger: 0.06, ease: "expo.out", delay: 0.2 });
      });
      gsap.from("[data-intro]", { opacity: 0, y: 24, duration: 1.2, stagger: 0.12, ease: "expo.out", delay: 0.6 });
    }, section);
    return () => ctx.revert();
  }, [dispatch]);

  const enter = useCallback(
    async (c: CabinId) => {
      setHover(null);
      if (phaseRef.current !== "cabins") await scrollToJourney(0.8);
      dispatch({ type: "seatMode", on: true, cabin: c });
    },
    [dispatch]
  );
  const exit = useCallback(() => dispatch({ type: "seatMode", on: false }), [dispatch]);

  const origin = getAirport(state.origin);
  const dest = getAirport(state.destination);

  return (
    <section id="journey" ref={section} className="relative h-[560vh]" aria-label="Fly over the Duskline aircraft">
      <div className="sticky top-0 h-svh w-full overflow-hidden">
        <div className="absolute inset-0">
          {/* Suspense keeps the client-only canvas from opting the page out of SSR */}
          <Suspense fallback={<SkyFallback />}>
            <FlightScene active={inView} />
          </Suspense>
        </div>

        {/* legibility veils */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-midnight/70 to-transparent" />
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_80%_at_12%_55%,rgba(16,23,43,0.78),rgba(16,23,43,0.35)_45%,transparent_75%)] transition-opacity duration-700"
          style={{ opacity: phase === "hero" ? 1 : 0 }}
        />

        {/* Section 1 — hero */}
        <div
          data-hero
          className="absolute inset-0 z-10 flex flex-col justify-end px-5 pb-8 pt-24 md:justify-center md:px-[6vw] md:pb-0 md:pt-16"
          style={{ pointerEvents: phase === "hero" ? "auto" : "none" }}
        >
          <p data-intro className="eyebrow text-[10px] text-ember">
            Evening departures only · {POETIC_CITY[origin.code] ?? origin.city} → {POETIC_CITY[dest.code] ?? dest.city}
          </p>
          <h1 data-headline className="mt-4 font-serif text-[clamp(46px,7.4vw,112px)] leading-[0.92] tracking-[-0.02em] text-ivory">
            Pick the window
            <br />
            <span className="italic text-[#e8a47c]">before</span> the fare.
          </h1>
          <p data-intro className="mt-4 max-w-[420px] text-[13.5px] leading-relaxed text-ivory/75 md:mt-5 md:text-[15px]">
            Every Duskline flight invites a different perspective. Find your place in the sky and discover a journey beyond the ordinary.
          </p>
          <div data-intro className="mt-5 md:mt-8">
            <SearchPanel />
          </div>
          <button
            data-intro
            onClick={() => scrollToJourney(PHASE.overhead + 0.1, 3)}
            className="mt-5 hidden items-center gap-2 text-[11.5px] text-ivory/55 transition-colors hover:text-ivory md:inline-flex"
          >
            <Mouse className="h-4 w-4 animate-bounce" /> or scroll to fly over the plane
          </button>
        </div>

        {/* Section 2 — showcase captions */}
        <div data-cap1 className="pointer-events-none absolute bottom-[12vh] left-5 z-10 max-w-md opacity-0 md:left-[6vw]">
          <p className="eyebrow text-ember">01 · The aircraft</p>
          <h2 className="mt-3 font-serif text-[clamp(38px,5vw,72px)] leading-[0.95]">
            Fly over <span className="italic text-champagne">the plane.</span>
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-ivory/70">
            Navy lacquer, a brass cheatline and a coral tail, finished for the last light of the day.
          </p>
        </div>
        <div data-cap2 className="pointer-events-none absolute right-5 top-[22vh] z-10 max-w-sm text-right opacity-0 md:right-[6vw]">
          <p className="eyebrow text-ember">02 · Four cabins</p>
          <h2 className="mt-3 font-serif text-[clamp(38px,5vw,72px)] leading-[0.95]">
            Lift the <span className="italic text-champagne">roof.</span>
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-ivory/70">
            Look down into every row, from the 3-3-3 cabin aft to the glass dome over the nose.
          </p>
        </div>

        {/* Section 3 — cutaway & seats */}
        <CutawayOverlay hover={hover} setHover={setHover} onEnter={enter} />
        {phase === "cabins" && !state.seatMode && <CabinHoverCard cabin={hover} />}

        <AnimatePresence>
          {state.seatMode && (
            <motion.div
              key="seat-stage"
              className="absolute inset-0 z-20 flex items-center justify-center px-2 pb-24 pt-28"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.6, delay: 0.15 }}
            >
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-midnight/40 via-midnight/10 to-midnight/50" />
              <SeatStage />
            </motion.div>
          )}
        </AnimatePresence>

        <div data-cabinui className="absolute inset-x-0 top-[72px] z-30 flex flex-col items-center gap-2 opacity-0" style={{ pointerEvents: phase === "cabins" ? "auto" : "none" }}>
          {state.seatMode ? (
            <>
              <CabinTabs onEnter={(c) => dispatch({ type: "activeCabin", cabin: c })} />
              <span className="glass inline-flex items-center gap-2 rounded-full px-3 py-1 text-[10.5px] text-ivory/75">
                <span className="h-1.5 w-1.5 rounded-full bg-ember" />
                {state.activeCabin === "observatory" ? "One suite per flight · sleeps two" : "Choose a seat · the A side faces the sunset"}
              </span>
            </>
          ) : (
            <span className="glass inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] text-ivory/80">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ember" /> Choose a cabin to step inside
            </span>
          )}
        </div>

        {state.seatMode && (
          <button
            onClick={exit}
            aria-label="Back to the whole plane"
            className="btn-ghost absolute left-5 top-[76px] z-30 hidden h-9 w-9 place-items-center rounded-full md:grid md:left-[2.2vw]"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
        )}

        <div data-cabinui className="absolute inset-x-0 bottom-4 z-30 flex justify-center opacity-0 md:bottom-6" style={{ pointerEvents: phase === "cabins" ? "auto" : "none" }}>
          <CabinBar hover={hover} setHover={setHover} onEnter={enter} onExit={exit} />
        </div>

        <AnimatePresence>
          {state.notice && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="glass-light absolute bottom-28 left-1/2 z-40 -translate-x-1/2 rounded-full px-4 py-2 text-xs"
              onAnimationComplete={() => setTimeout(() => dispatch({ type: "notice", notice: null }), 2600)}
            >
              {state.notice}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
