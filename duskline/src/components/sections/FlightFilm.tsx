"use client";

import dynamic from "next/dynamic";
import { Suspense, useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { distanceKm, getAirport, type Airport } from "@/mock/airports";
import { gsap, ScrollTrigger, scrollToY } from "@/lib/scroll";
import { useIsoLayoutEffect, useMediaQuery } from "@/lib/hooks";
import { useBooking } from "@/store/booking";
import { CHAPTERS, film, hudAlt, hudRemaining, hudSpeed, routeFraction } from "@/components/three/film/timeline";

/**
 * THE JOURNEY — a ~700vh scroll film. A sticky full-screen canvas flies the
 * Duskline wide-body from a dusk departure to a night approach in one
 * continuous shot; the DOM overlay carries chapter typography, a chapter
 * rail and a small story-telemetry HUD.
 */

const FilmFallback = () => (
  <div className="absolute inset-0 bg-[linear-gradient(180deg,#0c1130_0%,#2a2346_45%,#6a4a5e_75%,#b8705a_100%)]" />
);

const FlightFilmScene = dynamic(() => import("@/components/three/FlightFilmScene"), {
  ssr: false,
  loading: FilmFallback,
});

/** IntersectionObserver flag that starts false (nothing mounts until near). */
function useNear(ref: RefObject<HTMLElement | null>, rootMargin: string) {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, rootMargin]);
  return near;
}

type Part = { t: string; accent?: boolean };
type Copy = { headline: Part[]; line: string; place: string };

function chapterCopy(origin: Airport, dest: Airport): Copy[] {
  return [
    {
      headline: [{ t: "Doors close at" }, { t: "dusk.", accent: true }],
      line: `${origin.city}, runway lit end to end. The only departure tonight.`,
      place: "md:left-[6vw] md:right-auto md:bottom-[13vh]",
    },
    {
      headline: [{ t: "Wheels", accent: true }, { t: "up." }],
      line: "A hundred and sixty knots, one long breath, then only air.",
      place: "md:left-[6vw] md:right-auto md:top-[24vh] md:bottom-auto",
    },
    {
      headline: [{ t: "Through the" }, { t: "weather.", accent: true }],
      line: "Ten quiet seconds of white. Then the light finds the wing again.",
      place: "md:left-1/2 md:right-auto md:top-[16vh] md:bottom-auto md:-translate-x-1/2 md:text-center md:items-center",
    },
    {
      headline: [{ t: "The long" }, { t: "golden", accent: true }, { t: "hour." }],
      line: "We fly with the sunset, so it lasts the whole way across.",
      place: "md:right-[9vw] md:left-auto md:top-[24vh] md:bottom-auto md:text-right md:items-end",
    },
    {
      headline: [{ t: "Where the" }, { t: "blue", accent: true }, { t: "runs out." }],
      line: "Above the weather the sky thins to ink, and the stars come out early.",
      place: "md:left-[6vw] md:right-auto md:top-[24vh] md:bottom-auto",
    },
    {
      headline: [{ t: `${dest.city},` }, { t: "lit", accent: true }, { t: "from above." }],
      line: "Gear down over a grid of streetlights. Short final, right on time.",
      place: "md:right-[9vw] md:left-auto md:top-[20vh] md:bottom-auto md:text-right md:items-end",
    },
  ];
}

const pad = (n: number) => String(n).padStart(2, "0");
const fmt = (n: number) => n.toLocaleString("en-US");

/** Departure is always at dusk: 18:40 local at the origin (story time). */
function localTime(p: number, origin: Airport, dest: Airport, km: number) {
  const hours = km / 850 + 0.5;
  const f = routeFraction(p);
  const elapsed = p < CHAPTERS[1].start ? (p / CHAPTERS[1].start) * 0.12 : 0.12 + f * hours;
  const utc = 18 + 40 / 60 - origin.utcOffset + elapsed;
  const local = (((utc + origin.utcOffset + (dest.utcOffset - origin.utcOffset) * f) % 24) + 24) % 24;
  const m = Math.floor(local * 60) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

export function FlightFilm() {
  const section = useRef<HTMLElement>(null);
  const { state } = useBooking();
  const origin = getAirport(state.origin);
  const dest = getAirport(state.destination);
  const km = Math.round(distanceKm(origin, dest));
  const copy = chapterCopy(origin, dest);

  const near = useNear(section, "100% 0px 100% 0px");
  const visible = useNear(section, "0px");
  const lite = useMediaQuery("(max-width: 767px), (pointer: coarse)");
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const [chapter, setChapter] = useState(0);
  const chapterRef = useRef(0);

  const altEl = useRef<HTMLSpanElement>(null);
  const gsEl = useRef<HTMLSpanElement>(null);
  const timeEl = useRef<HTMLSpanElement>(null);
  const distEl = useRef<HTMLSpanElement>(null);
  const barEl = useRef<HTMLSpanElement>(null);
  const hudP = useRef(0);
  // Latest route for the HUD updater without re-creating the timeline.
  const route = useRef({ origin, dest, km });
  const writeRef = useRef<((p: number) => void) | null>(null);
  useEffect(() => {
    route.current = { origin, dest, km };
    writeRef.current?.(hudP.current);
  }, [origin, dest, km]);

  useIsoLayoutEffect(() => {
    const writeHud = (p: number) => {
      hudP.current = p;
      const r = route.current;
      if (altEl.current) altEl.current.textContent = fmt(hudAlt(p));
      if (gsEl.current) gsEl.current.textContent = fmt(hudSpeed(p));
      if (timeEl.current) timeEl.current.textContent = localTime(p, r.origin, r.dest, r.km);
      if (distEl.current) distEl.current.textContent = fmt(hudRemaining(p, r.km));
      if (barEl.current) barEl.current.style.transform = `scaleY(${p})`;
    };

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: section.current,
        start: "top top",
        end: "bottom bottom",
        onUpdate(self) {
          const p = self.progress;
          film.progress = p;
          let i = CHAPTERS.findIndex((c) => p < c.end);
          if (i < 0) i = CHAPTERS.length - 1;
          if (i !== chapterRef.current) {
            chapterRef.current = i;
            setChapter(i);
          }
        },
      });

      // Typography + HUD, scrubbed with a little lag so it feels damped.
      const proxy = { p: 0 };
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: { id: "film-hud", trigger: section.current, start: "top top", end: "bottom bottom", scrub: 0.7 },
      });
      tl.to(proxy, { p: 1, duration: 1, onUpdate: () => writeHud(proxy.p) }, 0);
      CHAPTERS.forEach((c, i) => {
        const len = c.end - c.start;
        const sel = `[data-ch="${i}"] [data-r]`;
        const scrim = `[data-ch="${i}"] [data-s]`;
        const hidden = { opacity: 0, yPercent: 60, filter: "blur(10px)" };
        const shown = { opacity: 1, yPercent: 0, filter: "blur(0px)" };
        if (i === 0) {
          // The opening title plays in time as the section arrives.
          gsap.fromTo(sel, hidden, {
            ...shown,
            duration: 1.3,
            stagger: 0.08,
            ease: "expo.out",
            scrollTrigger: { trigger: section.current, start: "top 45%", toggleActions: "play none none reverse" },
          });
          gsap.to(scrim, { opacity: 1, duration: 1.3, scrollTrigger: { trigger: section.current, start: "top 45%", toggleActions: "play none none reverse" } });
        } else {
          tl.fromTo(sel, hidden, { ...shown, duration: len * 0.2, stagger: len * 0.025, ease: "power3.out" }, c.start + len * 0.08);
          tl.fromTo(scrim, { opacity: 0 }, { opacity: 1, duration: len * 0.2 }, c.start + len * 0.08);
        }
        if (i === 0) {
          // The opening title animates in on its own clock, so its exit is
          // scrubbed on the wrapper; otherwise a late "play" would revive it.
          tl.fromTo(`[data-ch="0"]`, { opacity: 1 }, { opacity: 0, duration: len * 0.14, ease: "power2.in" }, c.end - len * 0.2);
        } else if (i < CHAPTERS.length - 1) {
          tl.to(
            sel,
            { opacity: 0, yPercent: -40, filter: "blur(6px)", duration: len * 0.14, stagger: len * 0.012, ease: "power2.in", immediateRender: false },
            c.end - len * 0.2
          );
          tl.to(scrim, { opacity: 0, duration: len * 0.16, immediateRender: false }, c.end - len * 0.2);
        }
      });
      writeHud(0);
    }, section);
    writeRef.current = writeHud;
    return () => ctx.revert();
  }, [altEl, gsEl, timeEl, distEl, barEl]);

  const jump = useCallback((i: number) => {
    const el = section.current;
    if (!el) return;
    const c = CHAPTERS[i];
    const top = el.getBoundingClientRect().top + window.scrollY;
    const span = el.offsetHeight - window.innerHeight;
    scrollToY(top + span * (c.start + (c.end - c.start) * (i === 0 ? 0.02 : 0.4)), 2.2);
  }, []);

  return (
    <section id="the-journey" ref={section} className="relative h-[700vh] bg-ink" aria-label="The journey: a scroll-driven flight film">
      <h2 className="sr-only">The journey, from dusk departure to night arrival</h2>
      <div className="sticky top-0 h-svh w-full overflow-hidden">
        <div className="absolute inset-0" aria-hidden>
          {near ? (
            <Suspense fallback={<FilmFallback />}>
              <FlightFilmScene active={visible} lite={lite} reduced={reduced} />
            </Suspense>
          ) : (
            <FilmFallback />
          )}
        </div>

        {/* Legibility veils: soft vignette and a low gradient for the HUD. */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_120%_90%_at_50%_45%,transparent_55%,rgba(11,16,32,0.55))]" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[34vh] bg-gradient-to-t from-ink/70 via-ink/25 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-ink/55 to-transparent" />

        {/* Chapter typography */}
        {copy.map((c, i) => (
          <div
            key={CHAPTERS[i].id}
            data-ch={i}
            className={`pointer-events-none absolute bottom-[16vh] left-5 right-5 z-10 flex max-w-[620px] flex-col ${c.place}`}
            aria-hidden={chapter !== i}
          >
            {/* Soft dark scrim so the type holds up over white cloud and golden sky. */}
            <div
              data-s
              aria-hidden
              className="absolute -inset-x-24 -inset-y-20 -z-10 bg-[radial-gradient(closest-side,rgba(11,16,32,0.5),rgba(11,16,32,0.18)_60%,transparent)] opacity-0"
            />
            <p data-r className="eyebrow text-[10px] text-champagne/90 opacity-0">
              Chapter {pad(i + 1)} / 06 · {CHAPTERS[i].name}
            </p>
            <h3 className="mt-4 font-serif text-[clamp(44px,6.6vw,104px)] leading-[0.92] tracking-[-0.02em] text-ivory [text-shadow:0_2px_24px_rgba(11,16,32,0.6),0_0_2px_rgba(11,16,32,0.35)]">
              {c.headline.map((part, k) => (
                <span key={k}>
                  {k > 0 && " "}
                  {part.t.split(" ").map((w, j) => (
                    <span key={j}>
                      {j > 0 && " "}
                      <span data-r className={`inline-block opacity-0 ${part.accent ? "italic pr-[0.06em] text-champagne" : ""}`}>
                        {w}
                      </span>
                    </span>
                  ))}
                </span>
              ))}
            </h3>
            <p data-r className="mt-4 max-w-[400px] text-[14px] leading-relaxed text-ivory/75 opacity-0 md:text-[15px]">
              {c.line}
            </p>
          </div>
        ))}

        {/* Chapter rail */}
        <nav aria-label="Journey chapters" className="absolute right-3 top-1/2 z-20 -translate-y-1/2 md:right-[2.4vw]">
          <div className="relative flex flex-col gap-1">
            <span className="absolute bottom-2 right-[5px] top-2 w-px bg-ivory/12" aria-hidden />
            <span
              ref={barEl}
              className="absolute bottom-2 right-[5px] top-2 w-px origin-top bg-champagne/70"
              style={{ transform: "scaleY(0)" }}
              aria-hidden
            />
            {CHAPTERS.map((c, i) => (
              <button
                key={c.id}
                onClick={() => jump(i)}
                aria-current={chapter === i ? "step" : undefined}
                className="group relative flex h-7 items-center justify-end gap-3 pl-3"
              >
                <span
                  className={`hidden font-mono text-[9.5px] uppercase tracking-[0.24em] transition-all duration-500 md:inline ${
                    chapter === i ? "text-champagne opacity-100" : "translate-x-1 text-ivory/50 opacity-0 group-hover:translate-x-0 group-hover:opacity-100"
                  }`}
                >
                  {pad(i + 1)} · {c.name}
                </span>
                <span
                  className={`relative z-10 block rounded-full transition-all duration-500 ${
                    chapter === i ? "h-[11px] w-[11px] border border-champagne bg-ink" : "mr-[2px] h-[7px] w-[7px] bg-ivory/35 group-hover:bg-ivory/80"
                  }`}
                />
              </button>
            ))}
          </div>
        </nav>

        {/* Story telemetry */}
        <div className="pointer-events-none absolute left-5 top-[84px] z-20 font-mono text-[9.5px] uppercase tracking-[0.2em] text-ivory/70 md:bottom-8 md:left-auto md:right-[6vw] md:top-auto md:text-right">
          <p className="text-champagne/80">
            DL 001 · {origin.code} → {dest.code}
          </p>
          <dl className="mt-2 grid grid-cols-[auto_auto] gap-x-4 gap-y-1 md:justify-end">
            <dt className="text-ivory/40">Alt</dt>
            <dd className="tabular-nums">
              <span ref={altEl}>0</span> ft
            </dd>
            <dt className="text-ivory/40">GS</dt>
            <dd className="tabular-nums">
              <span ref={gsEl}>0</span> kt
            </dd>
            <dt className="text-ivory/40">Local</dt>
            <dd className="tabular-nums">
              <span ref={timeEl}>18:40</span>
            </dd>
            <dt className="text-ivory/40">To go</dt>
            <dd className="tabular-nums">
              <span ref={distEl}>{fmt(km)}</span> km
            </dd>
          </dl>
          <p className="mt-2 text-[8.5px] tracking-[0.22em] text-ivory/35">A story in six chapters · not live data</p>
        </div>
      </div>
    </section>
  );
}
