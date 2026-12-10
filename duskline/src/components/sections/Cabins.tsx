"use client";

import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { useRef } from "react";
import { getCabin, type CabinId } from "@/lib/api";
import { usd } from "@/lib/format";
import { gsap, scrollToJourney } from "@/lib/scroll";
import { useIsoLayoutEffect } from "@/lib/hooks";
import { useStep } from "@/lib/useStep";
import { useBooking } from "@/store/booking";

/**
 * Section 4 — three cabin "chapters", each cut like a different shot of a
 * travel film so no two read alike:
 *   Economy   · letterboxed push-in down the aisle
 *   Premium   · editorial split with a vertical wipe and parallax pan
 *   First     · suite doors slide apart onto the cabin
 * The Observatory follows as its own section.
 */
export function Cabins() {
  const root = useRef<HTMLDivElement>(null);
  useStep(root, 2);
  return (
    <div id="cabins" ref={root} aria-label="The cabins">
      <EconomyChapter />
      <PremiumChapter />
      <FirstChapter />
    </div>
  );
}

function useChooseCabin() {
  const { dispatch } = useBooking();
  return async (id: CabinId) => {
    dispatch({ type: "activeCabin", cabin: id });
    await scrollToJourney(0.8, 2.2);
    dispatch({ type: "seatMode", on: true, cabin: id });
  };
}

function ChooseButton({ id, label }: { id: CabinId; label: string }) {
  const choose = useChooseCabin();
  return (
    <button
      onClick={() => choose(id)}
      className="group inline-flex items-center gap-3 rounded-full border border-champagne/35 bg-ink/30 py-2.5 pl-5 pr-2.5 text-[13px] text-ivory backdrop-blur-md transition-colors duration-500 hover:border-ember hover:bg-ember/15"
    >
      {label}
      <span className="grid h-7 w-7 place-items-center rounded-full bg-champagne/90 text-ink transition-transform duration-500 group-hover:translate-x-0.5 group-hover:bg-ember">
        <ArrowRight className="h-3.5 w-3.5" />
      </span>
    </button>
  );
}

function Specs({ items, className = "" }: { items: [string, string][]; className?: string }) {
  return (
    <dl className={`grid grid-cols-2 gap-x-8 gap-y-5 sm:grid-cols-4 ${className}`}>
      {items.map(([k, v]) => (
        <div key={k} data-copy>
          <dt className="font-mono text-[9.5px] uppercase tracking-[0.28em] text-ivory/45">{k}</dt>
          <dd className="mt-1.5 font-serif text-[26px] leading-none text-ivory">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ------------------------------------------------------------------ */
/* 01 · Economy — letterboxed push-in                                 */
/* ------------------------------------------------------------------ */

function EconomyChapter() {
  const root = useRef<HTMLElement>(null);
  const cabin = getCabin("economy");
  useIsoLayoutEffect(() => {
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: { trigger: root.current, start: "top top", end: "bottom bottom", scrub: 0.8 },
      });
      tl.fromTo("[data-bar-top]", { yPercent: 0 }, { yPercent: -100, duration: 0.3, ease: "power2.inOut" }, 0)
        .fromTo("[data-bar-bot]", { yPercent: 0 }, { yPercent: 100, duration: 0.3, ease: "power2.inOut" }, 0)
        .fromTo("[data-img]", { scale: 1.32 }, { scale: 1.04, duration: 1 }, 0)
        .fromTo("[data-title]", { scale: 1.25, opacity: 0, filter: "blur(14px)" }, { scale: 1, opacity: 1, filter: "blur(0px)", duration: 0.3, ease: "power2.out" }, 0.12)
        .fromTo("[data-copy]", { opacity: 0, y: 26 }, { opacity: 1, y: 0, stagger: 0.03, duration: 0.18 }, 0.3)
        .fromTo("[data-inset]", { opacity: 0, y: 80, rotate: 3 }, { opacity: 1, y: 0, rotate: 0, duration: 0.3, ease: "power2.out" }, 0.38)
        .to("[data-title]", { yPercent: -18, duration: 0.4 }, 0.6)
        .to("[data-inset]", { y: -60, duration: 0.4 }, 0.6);
    }, root);
    return () => ctx.revert();
  }, []);

  return (
    <section ref={root} className="relative h-[230vh] bg-ink" aria-label="Economy">
      <div className="sticky top-0 h-svh overflow-hidden">
        <div data-img className="absolute inset-0 will-change-transform">
          <Image src={cabin.image} alt="Economy cabin at night, rows of seats under low blue light" fill sizes="100vw" className="object-cover object-[50%_60%]" />
        </div>
        {/* navy grade with a warm ember glow from the bins */}
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,16,32,0.55),rgba(16,23,43,0.25)_40%,rgba(11,16,32,0.92))]" />
        <div className="absolute inset-0 mix-blend-soft-light bg-[radial-gradient(ellipse_at_70%_20%,rgba(217,133,96,0.55),transparent_60%)]" />

        <div className="relative z-10 flex h-full flex-col justify-end px-6 pb-[11vh] md:px-[6vw]">
          <p data-copy className="eyebrow text-champagne/90">Cabin 01 / 04 · {cabin.layout}</p>
          <h2 data-title className="mt-3 origin-bottom-left font-serif text-[clamp(84px,17vw,280px)] leading-[0.8] tracking-[-0.03em]">
            Economy
          </h2>
          <div className="mt-8 flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
            <div className="max-w-md">
              <p data-copy className="text-[15px] leading-relaxed text-ivory/75">{cabin.blurb}</p>
              <div data-copy className="mt-7">
                <ChooseButton id="economy" label={`Choose a seat · from $${usd(cabin.from)}`} />
              </div>
            </div>
            <Specs
              className="md:max-w-[560px]"
              items={[
                ["Pitch", "31″"],
                ["Width", "18.4″"],
                ["Screen", "13″"],
                ["From", `$${usd(cabin.from)}`],
              ]}
            />
          </div>
        </div>

        {/* The Duskline seat itself, framed like a still on the cutting-room wall. */}
        <figure data-inset className="absolute right-[6vw] top-[16vh] z-10 hidden w-[min(25vw,380px)] lg:block">
          <div className="relative aspect-[4/5] overflow-hidden rounded-[3px] border border-champagne/25 shadow-[0_40px_90px_-30px_rgba(0,0,0,0.8)]">
            <Image src="/media/economy.jpg" alt="Duskline economy seat in navy wool with a cognac leather headrest" fill sizes="380px" className="object-cover object-[60%_60%]" />
          </div>
          <figcaption className="mt-3 flex justify-between font-mono text-[9.5px] uppercase tracking-[0.26em] text-ivory/50">
            <span>Navy wool · cognac leather</span>
            <span>Row 32</span>
          </figcaption>
        </figure>

        <div data-bar-top className="absolute inset-x-0 top-0 z-20 h-[22vh] bg-black" />
        <div data-bar-bot className="absolute inset-x-0 bottom-0 z-20 h-[22vh] bg-black" />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 02 · Premium — editorial split                                     */
/* ------------------------------------------------------------------ */

function PremiumChapter() {
  const root = useRef<HTMLElement>(null);
  const cabin = getCabin("premium");
  useIsoLayoutEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo(
        "[data-wipe]",
        { clipPath: "inset(100% 0% 0% 0%)" },
        {
          clipPath: "inset(0% 0% 0% 0%)",
          ease: "power3.inOut",
          scrollTrigger: { trigger: "[data-wipe]", start: "top 85%", end: "top 25%", scrub: 0.8 },
        }
      );
      gsap.fromTo("[data-pan]", { xPercent: -6, scale: 1.2 }, {
        xPercent: 4,
        scale: 1.08,
        ease: "none",
        scrollTrigger: { trigger: root.current, start: "top bottom", end: "bottom top", scrub: true },
      });
      gsap.fromTo("[data-tile]", { yPercent: 30 }, {
        yPercent: -25,
        ease: "none",
        scrollTrigger: { trigger: root.current, start: "top bottom", end: "bottom top", scrub: true },
      });
      gsap.from("[data-rise]", {
        opacity: 0,
        y: 40,
        stagger: 0.08,
        duration: 1.1,
        ease: "power3.out",
        scrollTrigger: { trigger: root.current, start: "top 60%" },
      });
    }, root);
    return () => ctx.revert();
  }, []);

  return (
    <section
      ref={root}
      className="relative overflow-hidden bg-[radial-gradient(ellipse_at_20%_10%,#22213f,#10172b_55%,#0b1020)] px-6 py-[18vh] md:px-[6vw]"
      aria-label="Premium"
    >
      <div className="grid items-center gap-14 md:grid-cols-12">
        <div className="md:col-span-5">
          <span data-rise className="block font-serif text-[clamp(120px,14vw,220px)] italic leading-[0.7] text-champagne/15">02</span>
          <p data-rise className="eyebrow -mt-4 text-champagne/90">Cabin 02 / 04 · {cabin.layout}</p>
          <h2 data-rise className="mt-4 font-serif text-[clamp(64px,8vw,128px)] leading-[0.86] tracking-[-0.02em]">
            Prem<span className="italic text-champagne">ium</span>
          </h2>
          <p data-rise className="mt-6 max-w-sm text-[15px] leading-relaxed text-ivory/70">{cabin.blurb}</p>
          <div data-rise className="mt-10 border-t border-white/10 pt-7">
            <Specs
              items={[
                ["Pitch", "38″"],
                ["Recline", "8″"],
                ["Layout", cabin.layout],
                ["From", `$${usd(cabin.from)}`],
              ]}
            />
          </div>
          <div data-rise className="mt-10">
            <ChooseButton id="premium" label="Choose a seat in Premium" />
          </div>
        </div>
        <div className="relative md:col-span-7">
          <div data-wipe className="relative aspect-[4/5] overflow-hidden rounded-[2px] md:aspect-[5/6]">
            <div data-pan className="absolute inset-0 will-change-transform">
              <Image src={cabin.image} alt="Premium cabin seat with dark leather, quilted walls and copper trim" fill sizes="(min-width: 768px) 58vw, 100vw" className="object-cover object-[40%_50%]" />
            </div>
            <div className="absolute inset-0 bg-[linear-gradient(200deg,transparent_40%,rgba(11,16,32,0.65))]" />
            <p className="absolute bottom-6 left-6 font-mono text-[10px] uppercase tracking-[0.3em] text-ivory/70">Rows 14 — 24 · walnut, leather, a lamp of your own</p>
          </div>
          <figure data-tile className="absolute -bottom-16 -left-10 hidden w-[38%] md:block">
            <div className="relative aspect-[4/3] overflow-hidden rounded-[2px] border border-champagne/25 shadow-[0_40px_80px_-30px_rgba(0,0,0,0.85)]">
              <Image src="/media/photos/detail-1.jpg" alt="Diamond-quilted cognac leather with contrast stitching" fill sizes="22vw" className="object-cover" />
            </div>
            <figcaption className="mt-3 font-mono text-[9.5px] uppercase tracking-[0.26em] text-ivory/50">Hand-stitched cognac leather</figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 03 · First Suite — doors slide apart                               */
/* ------------------------------------------------------------------ */

function FirstChapter() {
  const root = useRef<HTMLElement>(null);
  const cabin = getCabin("first");
  useIsoLayoutEffect(() => {
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: { trigger: root.current, start: "top top", end: "bottom bottom", scrub: 0.9 },
      });
      tl.fromTo("[data-door-l]", { xPercent: 0 }, { xPercent: -101, duration: 0.45, ease: "power2.inOut" }, 0.08)
        .fromTo("[data-door-r]", { xPercent: 0 }, { xPercent: 101, duration: 0.45, ease: "power2.inOut" }, 0.08)
        .fromTo("[data-door-title]", { opacity: 1, letterSpacing: "0em" }, { opacity: 0, letterSpacing: "0.2em", duration: 0.2 }, 0.05)
        .fromTo("[data-img]", { scale: 1.28 }, { scale: 1.02, duration: 0.9 }, 0.08)
        .fromTo("[data-card]", { opacity: 0, x: 60 }, { opacity: 1, x: 0, duration: 0.25, ease: "power2.out" }, 0.48)
        .fromTo("[data-copy]", { opacity: 0, y: 24 }, { opacity: 1, y: 0, stagger: 0.025, duration: 0.15 }, 0.5)
        .to({}, { duration: 0.2 }, 0.8);
    }, root);
    return () => ctx.revert();
  }, []);

  const walnut =
    "repeating-linear-gradient(92deg, rgba(255,255,255,0.025) 0 2px, transparent 2px 9px), linear-gradient(90deg, #2a160c, #4a2a16 45%, #3a2010 60%, #24130a)";

  return (
    <section ref={root} className="relative h-[240vh] bg-ink" aria-label="First Suite">
      <div className="sticky top-0 h-svh overflow-hidden">
        <div data-img className="absolute inset-0 will-change-transform">
          <Image
            src={cabin.image}
            alt="First Suite cabin with cream leather armchairs, wood trim and golden ceiling light"
            fill
            sizes="100vw"
            className="object-cover object-[50%_55%] [filter:sepia(0.28)_saturate(1.05)_brightness(0.78)_contrast(1.05)]"
          />
        </div>
        {/* dusk grade: the daylight in the windows becomes evening */}
        <div className="absolute inset-0 mix-blend-multiply bg-[linear-gradient(180deg,#5a4a78,#d9a77a_55%,#6b3f2a)] opacity-70" />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(11,16,32,0.75),transparent_55%)]" />

        <div className="relative z-10 flex h-full items-end px-6 pb-[10vh] md:items-center md:px-[6vw] md:pb-0">
          <div data-card className="w-full max-w-[460px] rounded-[4px] border border-champagne/20 bg-[rgba(16,23,43,0.55)] p-8 backdrop-blur-xl">
            <p data-copy className="eyebrow text-champagne/90">Cabin 03 / 04 · {cabin.layout}</p>
            <h2 data-copy className="mt-4 font-serif text-[clamp(56px,6.4vw,104px)] leading-[0.86] tracking-[-0.02em]">
              First <span className="italic text-champagne">Suite</span>
            </h2>
            <p data-copy className="mt-5 text-[15px] leading-relaxed text-ivory/75">{cabin.blurb}</p>
            <ul className="mt-7 divide-y divide-white/10 border-y border-white/10">
              {[
                ["Bed", "80″ fully flat"],
                ["Privacy", "Closing door"],
                ["Dining", "On demand, à la carte"],
                ["Fare", `from $${usd(cabin.from)}`],
              ].map(([k, v]) => (
                <li key={k} data-copy className="flex items-baseline justify-between py-3">
                  <span className="font-mono text-[9.5px] uppercase tracking-[0.28em] text-ivory/45">{k}</span>
                  <span className="text-[14px] text-ivory">{v}</span>
                </li>
              ))}
            </ul>
            <div data-copy className="mt-8">
              <ChooseButton id="first" label="Choose a suite" />
            </div>
          </div>
        </div>

        {/* Suite doors */}
        <div data-door-l className="absolute inset-y-0 left-0 z-20 w-1/2 border-r border-champagne/40" style={{ background: walnut }}>
          <div className="absolute right-6 top-1/2 h-40 w-[3px] -translate-y-1/2 rounded-full bg-gradient-to-b from-[#8a6338] via-[#e7c28c] to-[#8a6338]" />
        </div>
        <div data-door-r className="absolute inset-y-0 right-0 z-20 w-1/2 border-l border-champagne/40" style={{ background: walnut }}>
          <div className="absolute left-6 top-1/2 h-40 w-[3px] -translate-y-1/2 rounded-full bg-gradient-to-b from-[#8a6338] via-[#e7c28c] to-[#8a6338]" />
        </div>
        <div data-door-title className="pointer-events-none absolute inset-0 z-30 grid place-items-center text-center">
          <div>
            <p className="eyebrow text-champagne/80">Cabin 03 / 04</p>
            <p className="mt-4 font-serif text-[clamp(44px,6vw,96px)] italic leading-none text-[#f1d9b5]">Please, come in.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
