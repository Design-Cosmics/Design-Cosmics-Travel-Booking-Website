"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowDown, ArrowRight, Flame, Sparkles, Sunset } from "lucide-react";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { SplitText } from "gsap/SplitText";
import { getSeatMap } from "@/lib/api";
import { usd } from "@/lib/format";
import { gsap, scrollToId, scrollToJourney } from "@/lib/scroll";
import { useInView, useIsoLayoutEffect, useMediaQuery } from "@/lib/hooks";
import { useStep } from "@/lib/useStep";
import { useBooking } from "@/store/booking";
import type { Mood } from "@/components/three/StarfieldScene";

gsap.registerPlugin(SplitText);

const StarfieldScene = dynamic(() => import("@/components/three/StarfieldScene"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 bg-[#050816]" />,
});

type Tab = "bedroom" | "lounge" | "dome";

/** Lighting presets. The 3D scene reads `mood`; the page chrome reads these CSS variables. */
const MOODS: { id: Mood; label: string; note: string; Icon: typeof Sunset; accent: string; accent2: string; glow: string }[] = [
  {
    id: "golden",
    label: "Golden hour",
    note: "Lamps low and amber; the last light still on the glass.",
    Icon: Sunset,
    accent: "#e8bd84",
    accent2: "#e48f63",
    glow: "rgba(226,140,90,0.55)",
  },
  {
    id: "candle",
    label: "Candlelight",
    note: "One flame on the table. The Milky Way comes forward.",
    Icon: Flame,
    accent: "#f0a160",
    accent2: "#e57a48",
    glow: "rgba(230,110,50,0.45)",
  },
  {
    id: "star",
    label: "Starlight",
    note: "Cabin lights out. Naked eye to magnitude six and a half.",
    Icon: Sparkles,
    accent: "#b9c3ff",
    accent2: "#9aa6f4",
    glow: "rgba(120,130,240,0.4)",
  },
];

function moodVars(id: Mood) {
  const m = MOODS.find((x) => x.id === id)!;
  return { "--obs-accent": m.accent, "--obs-accent-2": m.accent2, "--obs-glow": m.glow } as Record<string, string>;
}

const TABS: { id: Tab; label: string; title: string; text: string }[] = [
  {
    id: "bedroom",
    label: "Bedroom",
    title: "A real bed, under real stars.",
    text: "Egyptian cotton, a velvet throw in Duskline navy, and three windows that turn violet after dinner.",
  },
  {
    id: "lounge",
    label: "Lounge",
    title: "Leather, brass and a telescope.",
    text: "Two chaises face the horizon. The brass telescope is real; the steward knows the constellations.",
  },
  {
    id: "dome",
    label: "Star dome",
    title: "Forty thousand feet of clear sky.",
    text: "The roof is glass. Above the weather and away from the cities, the Milky Way is in focus all night.",
  },
];

export function Observatory() {
  const root = useRef<HTMLElement>(null);
  const suiteRef = useRef<HTMLDivElement>(null);
  const starsOn = useInView(suiteRef, "100px");
  const { state, dispatch } = useBooking();
  const [tab, setTab] = useState<Tab>("bedroom");
  const [mood, setMood] = useState<Mood>("golden");
  const [dimmer, setDimmer] = useState(80);
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const isMobile = useMediaQuery("(max-width: 767px)");
  // Mount the WebGL lounge only once the suite is within about a viewport; keep it after.
  const [starsNear, setStarsNear] = useState(false);
  useEffect(() => {
    const el = suiteRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setStarsNear(true);
          io.disconnect();
        }
      },
      { rootMargin: "100% 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const suiteSeat = useMemo(() => getSeatMap(state.flight, "observatory")[0], [state.flight]);
  const held = state.selectedSeats.some((s) => s.cabin === "observatory");
  useStep(root, 2);

  useIsoLayoutEffect(() => {
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: { trigger: "[data-ascent]", start: "top top", end: "bottom bottom", scrub: 1 },
      });
      tl.fromTo("[data-stairs]", { scale: 1.05 }, { scale: 1.45, duration: 0.6, ease: "power1.in" }, 0)
        .fromTo("[data-obs-title]", { opacity: 0 }, { opacity: 1, duration: 0.12 }, 0.06)
        .to("[data-obs-title]", { opacity: 0, y: -40, filter: "blur(10px)", duration: 0.12 }, 0.42)
        .fromTo("[data-corridor]", { opacity: 0, scale: 1.25 }, { opacity: 1, scale: 1.05, duration: 0.3 }, 0.45)
        .to("[data-corridor]", { scale: 1.35, duration: 0.3 }, 0.75)
        .fromTo("[data-corridor-copy]", { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.1 }, 0.62)
        .to("[data-ascent-fade]", { opacity: 1, duration: 0.12 }, 0.88);

      document.fonts?.ready.then(() => {
        const split = SplitText.create("[data-obs-heading]", { type: "chars" });
        gsap.from(split.chars, {
          opacity: 0,
          yPercent: 60,
          rotateX: -60,
          stagger: 0.035,
          duration: 1.4,
          ease: "expo.out",
          scrollTrigger: { trigger: "[data-ascent]", start: "top 40%" },
        });
      });

      gsap.from("[data-suite-reveal]", {
        opacity: 0,
        y: 40,
        stagger: 0.1,
        duration: 1.2,
        ease: "expo.out",
        scrollTrigger: { trigger: "[data-suite]", start: "top 65%" },
      });
      gsap.fromTo(
        "[data-arch]",
        { clipPath: "inset(30% 20% 0% 20% round 400px 400px 0 0)" },
        {
          clipPath: "inset(0% 0% 0% 0% round 400px 400px 0 0)",
          ease: "power2.out",
          scrollTrigger: { trigger: "[data-suite]", start: "top 80%", end: "top 20%", scrub: 1 },
        }
      );
    }, root);
    return () => ctx.revert();
  }, []);

  const hold = () => {
    if (!held) dispatch({ type: "toggleSeat", seat: suiteSeat });
    dispatch({ type: "activeCabin", cabin: "observatory" });
    scrollToId("board", 1.8);
  };

  const current = TABS.find((t) => t.id === tab)!;

  return (
    <section id="observatory" ref={root} aria-label="The Observatory" className="relative bg-[#050816]">
      {/* Ascent: stairs → corridor */}
      <div data-ascent className="relative h-[300vh]">
        <div className="sticky top-0 h-svh overflow-hidden">
          <div data-stairs className="absolute inset-0 origin-[50%_62%] will-change-transform">
            <Image src="/media/stairs.jpg" alt="Spiral walnut staircase lit in gold, rising toward a glass ceiling of stars" fill sizes="100vw" className="object-cover" />
          </div>
          <div data-corridor className="absolute inset-0 opacity-0 will-change-transform">
            <Image src="/media/corridor.jpg" alt="Curved walnut corridor of the upper deck under a starlit glass roof" fill sizes="100vw" className="object-cover" />
          </div>
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(5,8,22,0.55),rgba(5,8,22,0.85))]" />

          <div data-obs-title className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
            <p className="eyebrow text-ivory/60">Cabin 04 / 04</p>
            <h2 data-obs-heading className="mt-4 font-serif text-[clamp(64px,10.5vw,170px)] leading-[0.88] tracking-[-0.02em] [perspective:600px]">
              The <span className="italic text-champagne">Observatory</span>
            </h2>
            <p className="mt-6 font-serif text-[clamp(20px,2vw,28px)] italic text-ivory/85">Above the ordinary. Beyond the expected.</p>
            <p className="eyebrow mt-4 text-champagne/80">Upper deck · one per flight · ${usd(suiteSeat.price)}</p>
            <button
              onClick={() => scrollToId("suite", 2.2)}
              className="group mt-10 inline-flex items-center gap-3 rounded-full border border-champagne/40 bg-ink/30 px-6 py-3 text-[13px] text-ivory backdrop-blur-md transition-all duration-500 hover:border-champagne hover:bg-champagne/10"
            >
              Explore The Observatory
              <ArrowDown className="h-3.5 w-3.5 transition-transform duration-500 group-hover:translate-y-0.5" />
            </button>
          </div>

          <div data-corridor-copy className="absolute bottom-[12vh] left-6 max-w-md opacity-0 md:left-[6vw]">
            <p className="eyebrow text-ember">Upper deck</p>
            <p className="mt-3 font-serif text-[clamp(32px,4vw,60px)] leading-[0.95]">
              Twelve steps,
              <br />
              <span className="italic text-champagne">then the sky.</span>
            </p>
          </div>
          <div data-ascent-fade className="pointer-events-none absolute inset-0 bg-[#050816] opacity-0" />
        </div>
      </div>

      {/* The suite — full-bleed live dome, copy floating in a glass column */}
      <motion.div
        id="suite"
        ref={suiteRef}
        data-suite
        className="relative min-h-svh overflow-hidden"
        initial={false}
        animate={moodVars(mood)}
        transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="absolute inset-0">
          {starsNear && (
            <Suspense fallback={<div className="absolute inset-0 bg-[#050816]" />}>
              <StarfieldScene
                active={starsOn}
                mood={mood}
                dimmer={dimmer / 100}
                focus={tab === "dome"}
                reducedMotion={reducedMotion}
                lite={isMobile}
              />
            </Suspense>
          )}
        </div>
        {/* readability grades: a soft column of shade behind the copy, lifted in dome view */}
        <motion.div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(5,8,22,0.82)_0%,rgba(5,8,22,0.55)_34%,rgba(5,8,22,0)_62%)] max-md:bg-[linear-gradient(180deg,rgba(5,8,22,0.25),rgba(5,8,22,0.78)_55%)]"
          animate={{ opacity: tab === "dome" ? 0.55 : 1 }}
          transition={{ duration: 1.2 }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 mix-blend-soft-light"
          style={{ background: "radial-gradient(ellipse at 30% 100%, var(--obs-glow), transparent 60%)" }}
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-t from-[#050816] to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[#050816] to-transparent" />

        <div className="relative mx-auto grid min-h-svh max-w-[1500px] items-center gap-10 px-5 py-28 md:grid-cols-12 md:px-[6vw]">
          <div
            className="relative rounded-[28px] border border-white/10 bg-[linear-gradient(180deg,rgba(20,20,44,0.42),rgba(8,10,26,0.62))] p-6 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(244,239,232,0.07)] backdrop-blur-xl md:col-span-5 md:p-9"
            style={{ boxShadow: "0 40px 120px -40px rgba(0,0,0,0.8), inset 0 1px 0 rgba(244,239,232,0.07), 0 0 80px -30px var(--obs-glow)" }}
          >
            <p data-suite-reveal className="eyebrow text-[var(--obs-accent-2)]">
              The Observatory · Suite
            </p>
            <div data-suite-reveal className="mt-6 inline-flex rounded-full border border-white/10 bg-white/[0.04] p-1 backdrop-blur" role="tablist" aria-label="Observatory rooms">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => setTab(t.id)}
                  className={`relative rounded-full px-4 py-1.5 text-[12px] transition-colors duration-300 ${tab === t.id ? "text-midnight" : "text-ivory/70 hover:text-ivory"}`}
                >
                  {tab === t.id && (
                    <motion.span layoutId="obs-tab" className="absolute inset-0 rounded-full bg-ivory" transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} />
                  )}
                  <span className="relative">{t.label}</span>
                </button>
              ))}
            </div>
            <AnimatePresence mode="wait">
              <motion.div
                key={tab}
                initial={{ opacity: 0, y: 16, filter: "blur(6px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: -10, filter: "blur(6px)" }}
                transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              >
                <h3 className="mt-8 font-serif text-[clamp(38px,4.2vw,66px)] leading-[0.95]">{current.title}</h3>
                <p className="mt-5 max-w-md text-[15px] leading-relaxed text-ivory/72">{current.text}</p>
              </motion.div>
            </AnimatePresence>

            <MoodControl mood={mood} setMood={setMood} dimmer={dimmer} setDimmer={setDimmer} />

            <dl data-suite-reveal className="mt-8 grid max-w-md grid-cols-3 gap-6 border-t border-white/10 pt-6">
              {[
                ["Guests", "Up to 2"],
                ["Deck", "Upper"],
                ["Fare", `$${usd(suiteSeat.price)}`],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="eyebrow text-[9px] text-ivory/40">{k}</dt>
                  <dd className="mt-1 font-serif text-2xl">{v}</dd>
                </div>
              ))}
            </dl>
            <div data-suite-reveal className="mt-8 flex flex-wrap gap-3">
              <button onClick={hold} className="btn-ember inline-flex items-center gap-2 rounded-full px-5 py-3 text-[13px] font-medium">
                {held ? "Continue with the Observatory" : `Reserve the Observatory · $${usd(suiteSeat.price)}`}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={async () => {
                  await scrollToJourney(0.8, 2.4);
                  dispatch({ type: "seatMode", on: false });
                }}
                className="btn-ghost rounded-full px-5 py-3 text-[13px]"
              >
                Back to the plane
              </button>
            </div>
          </div>

          <div className="md:col-span-6 md:col-start-7">
            <motion.div
              animate={{ opacity: tab === "dome" ? 0 : 1, scale: tab === "dome" ? 0.94 : 1, y: tab === "dome" ? 30 : 0 }}
              transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
              className={tab === "dome" ? "pointer-events-none max-md:hidden" : ""}
              aria-hidden={tab === "dome"}
            >
              <div
                data-arch
                className="relative mx-auto aspect-[4/5] w-full max-w-[520px] overflow-hidden rounded-t-[400px] border shadow-[0_60px_140px_-40px_rgba(121,98,126,0.6)]"
                style={{ borderColor: "color-mix(in srgb, var(--obs-accent) 30%, transparent)" }}
              >
                <AnimatePresence mode="popLayout">
                  <motion.div
                    key={tab === "dome" ? "lounge" : tab}
                    className="absolute inset-0"
                    initial={{ opacity: 0, scale: 1.12 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 1.04 }}
                    transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <Image
                      src={tab === "bedroom" ? "/media/bedroom.jpg" : "/media/dome.jpg"}
                      alt={tab === "bedroom" ? "Observatory bedroom with navy velvet bed under a glass roof" : "Observatory lounge with leather chaise and brass telescope under the Milky Way"}
                      fill
                      sizes="(min-width: 768px) 40vw, 100vw"
                      className="object-cover"
                      style={{ objectPosition: tab === "bedroom" ? "35% 50%" : "30% 50%" }}
                    />
                  </motion.div>
                </AnimatePresence>
                <div className="pointer-events-none absolute inset-0 rounded-t-[400px] shadow-[inset_0_0_80px_rgba(5,8,22,0.8)]" />
              </div>
            </motion.div>
            <p className="mt-4 text-center font-mono text-[10px] tracking-[0.3em] text-ivory/45 md:mt-5">
              {tab === "dome" ? "LIVE SKY · LOOK UP" : tab === "bedroom" ? "BEDROOM · UPPER DECK" : "LOUNGE · UNDER THE DOME"}
            </p>
          </div>
        </div>

        {/* Dome-view readout, bottom right */}
        <AnimatePresence>
          {tab === "dome" && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.8, delay: 0.3 }}
              className="pointer-events-none absolute bottom-8 right-6 hidden text-right font-mono text-[10px] uppercase tracking-[0.28em] text-ivory/50 md:right-[6vw] md:block"
            >
              <p>FL 410 · Outside −56 °C</p>
              <p className="mt-1.5 text-[var(--obs-accent)]">Limiting magnitude {mood === "star" ? "6.5" : mood === "candle" ? "5.8" : "4.9"}</p>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </section>
  );
}

/** Mood presets + dimmer. Lives inside the floating glass column. */
function MoodControl({
  mood,
  setMood,
  dimmer,
  setDimmer,
}: {
  mood: Mood;
  setMood: (m: Mood) => void;
  dimmer: number;
  setDimmer: (v: number) => void;
}) {
  const current = MOODS.find((m) => m.id === mood)!;
  return (
    <div data-suite-reveal className="mt-8 border-t border-white/10 pt-6">
      <div className="flex items-baseline justify-between">
        <p className="eyebrow text-[9.5px] text-ivory/45">Mood · cabin lighting</p>
        <p className="font-mono text-[9.5px] tracking-[0.22em] text-[var(--obs-accent)]">{String(dimmer).padStart(3, "\u2007")}%</p>
      </div>
      <div role="radiogroup" aria-label="Cabin lighting mood" className="mt-3 grid grid-cols-3 gap-1 rounded-2xl border border-white/10 bg-black/20 p-1">
        {MOODS.map(({ id, label, Icon }) => {
          const on = id === mood;
          return (
            <button
              key={id}
              role="radio"
              aria-checked={on}
              onClick={() => setMood(id)}
              className={`relative flex flex-col items-center gap-1.5 rounded-xl px-2 py-2.5 text-[11.5px] transition-colors duration-500 ${on ? "text-ivory" : "text-ivory/55 hover:text-ivory/85"}`}
            >
              {on && (
                <motion.span
                  layoutId="obs-mood"
                  className="absolute inset-0 rounded-xl border bg-white/[0.06]"
                  style={{ borderColor: "color-mix(in srgb, var(--obs-accent) 45%, transparent)", boxShadow: "0 0 30px -8px var(--obs-glow)" }}
                  transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                />
              )}
              <Icon className="relative h-3.5 w-3.5" style={on ? { color: "var(--obs-accent)" } : undefined} strokeWidth={1.5} />
              <span className="relative">{label}</span>
            </button>
          );
        })}
      </div>
      <label className="mt-4 flex items-center gap-3">
        <span className="eyebrow w-14 shrink-0 text-[9px] text-ivory/40">Dimmer</span>
        <input
          type="range"
          min={15}
          max={100}
          step={1}
          value={dimmer}
          onChange={(e) => setDimmer(Number(e.target.value))}
          aria-label="Cabin light dimmer"
          className="h-px w-full cursor-pointer appearance-none bg-white/15 accent-[var(--obs-accent)] [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[var(--obs-accent)] [&::-webkit-slider-thumb]:shadow-[0_0_14px_var(--obs-glow)] [&::-moz-range-thumb]:h-3.5 [&::-moz-range-thumb]:w-3.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-[var(--obs-accent)]"
          style={{ background: `linear-gradient(90deg, var(--obs-accent) ${((dimmer - 15) / 85) * 100}%, rgba(255,255,255,0.15) 0)` }}
        />
      </label>
      <AnimatePresence mode="wait">
        <motion.p
          key={mood}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5 }}
          className="mt-3 font-serif text-[17px] italic leading-snug text-ivory/70"
        >
          {current.note}
        </motion.p>
      </AnimatePresence>
    </div>
  );
}
