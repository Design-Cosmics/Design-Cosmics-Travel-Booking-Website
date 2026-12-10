"use client";

import Image from "next/image";
import { useRef } from "react";
import { gsap } from "@/lib/scroll";
import { useIsoLayoutEffect } from "@/lib/hooks";
import { useStep } from "@/lib/useStep";

const DETAILS = [
  {
    src: "/media/photos/detail-3.jpg",
    pos: "55% 60%",
    zoom: 1.15,
    title: "Aisle light",
    text: "Brass rails glowing at 2700K, so the cabin reads by candlelight.",
    className: "md:col-span-5 md:row-span-2",
    aspect: "aspect-[4/5]",
    speed: -60,
  },
  {
    src: "/media/photos/detail-1.jpg",
    pos: "50% 50%",
    zoom: 1.1,
    title: "Cognac leather",
    text: "Hand-stitched headrests on navy herringbone wool.",
    className: "md:col-span-4 md:col-start-6 md:mt-24",
    aspect: "aspect-[4/3]",
    speed: 40,
  },
  {
    src: "/media/photos/bedroom.jpg",
    pos: "30% 55%",
    zoom: 1.15,
    title: "Walnut & brass",
    text: "Book-matched veneers and lamps that dim with the sky outside.",
    className: "md:col-span-3 md:col-start-10 md:-mt-10",
    aspect: "aspect-[3/4]",
    speed: -30,
  },
  {
    src: "/media/photos/detail-2.jpg",
    pos: "50% 50%",
    zoom: 1.1,
    title: "Night windows",
    text: "After dinner the horizon turns violet, then black, then stars.",
    className: "md:col-span-6 md:col-start-6 md:mt-8",
    aspect: "aspect-[16/10]",
    speed: 70,
  },
];

/** Section 5 — a dolly out of the window, then a mosaic of finishes. */
export function Interiors() {
  const root = useRef<HTMLElement>(null);
  useStep(root, 3);

  useIsoLayoutEffect(() => {
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: { trigger: "[data-window]", start: "top top", end: "bottom bottom", scrub: 1 },
      });
      tl.fromTo("[data-window-img]", { scale: 2.3 }, { scale: 1.02, duration: 1, ease: "power1.inOut" }, 0)
        .fromTo("[data-window-shade]", { opacity: 0.55 }, { opacity: 0.85, duration: 0.5 }, 0.4)
        .fromTo("[data-line='1']", { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.15 }, 0.15)
        .to("[data-line='1']", { opacity: 0, y: -30, duration: 0.08 }, 0.4)
        .fromTo("[data-line='2']", { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.15 }, 0.56)
        .fromTo("[data-line='3']", { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.15 }, 0.68)
        .to({}, { duration: 0.15 }, 0.85);

      gsap.utils.toArray<HTMLElement>("[data-detail]").forEach((el) => {
        const speed = Number(el.dataset.speed);
        gsap.fromTo(el, { y: speed }, { y: -speed, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: true } });
        const img = el.querySelector("[data-detail-img]");
        gsap.fromTo(
          el,
          { clipPath: "inset(18% 10% 18% 10%)", opacity: 0.3 },
          { clipPath: "inset(0% 0% 0% 0%)", opacity: 1, ease: "power2.out", scrollTrigger: { trigger: el, start: "top 92%", end: "top 45%", scrub: true } }
        );
        gsap.fromTo(img, { scale: 1.25 }, { scale: 1, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: true } });
      });

      gsap.from("[data-quote] span span", {
        yPercent: 100,
        opacity: 0,
        stagger: 0.08,
        duration: 1.3,
        ease: "expo.out",
        scrollTrigger: { trigger: "[data-quote]", start: "top 80%" },
      });
    }, root);
    return () => ctx.revert();
  }, []);

  return (
    <section ref={root} id="interiors" aria-label="Inside the cabin" className="relative bg-ink">
      {/* window dolly */}
      <div data-window className="relative h-[260vh]">
        <div className="sticky top-0 h-svh overflow-hidden">
          <div data-window-img className="absolute inset-0 origin-[27%_45%] will-change-transform">
            <Image src="/media/photos/window.jpg" alt="Through the cabin window: the wing and a low sun setting over the horizon" fill sizes="100vw" className="object-cover" />
          </div>
          <div data-window-shade className="absolute inset-0 bg-gradient-to-r from-ink via-ink/40 to-transparent" />
          <div className="absolute inset-0 flex items-end px-6 pb-[14vh] md:px-[6vw]">
            <div className="relative max-w-xl">
              <p data-line="1" className="font-serif text-[clamp(36px,5vw,76px)] leading-[0.95]">
                Westbound at dusk,
                <br />
                <span className="italic text-champagne">the sun waits for you.</span>
              </p>
              <div className="absolute bottom-0 left-0">
                <p data-line="2" className="font-serif text-[clamp(36px,5vw,76px)] leading-[0.95]">
                  Warm light. Quiet wood.
                  <br />
                  <span className="italic text-champagne">A window that holds the sunset.</span>
                </p>
                <p data-line="3" className="mt-5 max-w-sm text-sm leading-relaxed text-ivory/65">
                  Every A-side window faces the last light. Choose it on the map and it&rsquo;s yours for the next ninety minutes of gold.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* details mosaic */}
      <div className="relative px-5 pb-40 pt-28 md:px-[6vw]">
        <div className="mb-20 grid gap-8 md:grid-cols-12">
          <p className="eyebrow text-ember md:col-span-3">03 · The finish</p>
          <h2 data-quote className="font-serif text-[clamp(40px,5.6vw,92px)] leading-[0.95] md:col-span-9">
            <span className="block overflow-hidden">
              <span className="inline-block">Lit like a lounge</span>
            </span>
            <span className="block overflow-hidden">
              <span className="inline-block italic text-champagne">at golden hour.</span>
            </span>
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-x-6 gap-y-16 md:grid-cols-12">
          {DETAILS.map((d) => (
            <figure key={d.title} data-detail data-speed={d.speed} className={`relative ${d.className}`}>
              <div className={`relative w-full overflow-hidden rounded-[3px] ${d.aspect}`}>
                <div data-detail-img className="absolute inset-0">
                  <Image
                    src={d.src}
                    alt={d.title}
                    fill
                    sizes="(min-width: 768px) 40vw, 100vw"
                    className="object-cover"
                    style={{ objectPosition: d.pos, transform: `scale(${d.zoom})`, transformOrigin: d.pos }}
                  />
                </div>
                <div className="absolute inset-0 bg-gradient-to-t from-ink/70 via-transparent to-transparent" />
              </div>
              <figcaption className="mt-4 flex gap-4">
                <span className="font-serif text-2xl italic text-champagne">{d.title}</span>
                <span className="max-w-[260px] pt-1 text-[12.5px] leading-relaxed text-ivory/60">{d.text}</span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
