"use client";

import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Loader2, ShieldCheck } from "lucide-react";
import { HoloTilt } from "@/components/ui/HoloTilt";
import { ChooseYourView } from "@/components/view/ChooseYourView";
import { useMemo, useRef, useState } from "react";
import { BoardingPass } from "@/components/booking/BoardingPass";
import { ConfirmationFilm } from "@/components/booking/ConfirmationFilm";
import { createReservation, getAirport, getSeatMap, type Seat } from "@/lib/api";
import { dayMonth, money, usd, weekdayDayMonth } from "@/lib/format";
import { gsap, scrollToJourney } from "@/lib/scroll";
import { useIsoLayoutEffect } from "@/lib/hooks";
import { useStep } from "@/lib/useStep";
import { saveReservation } from "@/lib/reservations";
import { computeFare, paxTotal, useBooking } from "@/store/booking";

/** Section 7 — the floating boarding pass and the (demo) reservation. */
export function Booking() {
  const root = useRef<HTMLElement>(null);
  const { state, dispatch } = useBooking();
  const fare = computeFare(state);
  const [submitting, setSubmitting] = useState(false);
  const [tried, setTried] = useState(false);
  useStep(root, 4);

  useIsoLayoutEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo("[data-board-bg]", { scale: 1.25 }, { scale: 1, ease: "none", scrollTrigger: { trigger: root.current, start: "top bottom", end: "top top", scrub: true } });
      gsap.from("[data-pass]", {
        y: 80,
        rotateX: 18,
        opacity: 0,
        duration: 1.6,
        ease: "expo.out",
        scrollTrigger: { trigger: root.current, start: "top 55%" },
      });
      gsap.from("[data-board-reveal]", {
        y: 30,
        opacity: 0,
        stagger: 0.08,
        duration: 1.2,
        ease: "expo.out",
        scrollTrigger: { trigger: root.current, start: "top 50%" },
      });
    }, root);
    return () => ctx.revert();
  }, []);

  const n = paxTotal(state.pax);
  const hasSeats = state.selectedSeats.length > 0;
  const seatsLabel = state.selectedSeats[0]?.cabin === "observatory" ? "the Observatory" : state.selectedSeats.map((s) => s.id).join(", ");
  const namesOk = state.travellers.every((t) => t.firstName.trim() && t.lastName.trim());

  // Upgrade offer: best open Premium windows for the whole party.
  const upgrade = useMemo(() => {
    if (fare.cabin.id !== "economy") return null;
    const open = getSeatMap(state.flight, "premium").filter((s) => s.status === "open");
    const pick: Seat[] = [];
    const byRow = [...open].sort((a, b) => (a.position === "window" ? -1 : 1) - (b.position === "window" ? -1 : 1) || a.row - b.row);
    for (const s of byRow) if (pick.length < n) pick.push(s);
    if (pick.length < n) return null;
    const cost = pick.reduce((t, s) => t + s.price, 0);
    return { seats: pick, delta: Math.max(0, cost - fare.outbound) };
  }, [fare.cabin.id, fare.outbound, state.flight, n]);

  async function chooseSeat() {
    await scrollToJourney(0.8, 2.2);
    dispatch({ type: "seatMode", on: true, cabin: state.selectedSeats[0]?.cabin ?? state.activeCabin });
  }

  async function reserve() {
    setTried(true);
    if (!hasSeats || !namesOk) return;
    setSubmitting(true);
    const r = await createReservation({
      flight: state.flight,
      seats: state.selectedSeats,
      passengers: state.travellers,
      email: "",
      returnDate: state.returnDate,
      total: fare.total,
    });
    saveReservation(r);
    setSubmitting(false);
    dispatch({ type: "reservation", reservation: r });
  }

  const passenger = state.travellers[0]?.firstName.trim()
    ? `${state.travellers[0].firstName.trim()} ${state.travellers[0].lastName.trim().slice(0, 1)}.`.trim()
    : "Guest 1";

  return (
    <section id="board" ref={root} aria-label="Your booking" className="relative min-h-svh overflow-hidden bg-ink">
      <div data-board-bg className="absolute inset-0">
        <Image src="/media/photos/clouds.jpg" alt="" fill sizes="100vw" className="object-cover object-[50%_80%]" />
      </div>
      <div className="absolute inset-0 bg-gradient-to-r from-ink/85 via-ink/55 to-ink/30" />
      <div className="absolute inset-0 bg-gradient-to-t from-ink via-transparent to-ink/50" />

      <div className="relative mx-auto grid min-h-svh max-w-[1500px] items-center gap-10 px-5 py-28 lg:grid-cols-12 md:px-[6vw]">
        <div className="lg:col-span-7">
          <p data-board-reveal className="eyebrow text-ember">
            04 · Board
          </p>
          <h2 data-board-reveal className="mt-4 font-serif text-[clamp(44px,5.4vw,88px)] leading-[0.92]">
            Your window,
            <br />
            <span className="italic text-champagne">held until you&rsquo;re ready.</span>
          </h2>
          <div data-pass className="mt-10 [perspective:1200px]">
            <HoloTilt className="max-w-fit rounded-2xl">
              <BoardingPass flight={state.flight} cabin={fare.cabin} seats={state.selectedSeats} passenger={passenger} price={fare.outbound} />
            </HoloTilt>
          </div>
          {/* What the guest will see from the chosen seat (simulated preview). */}
          <ChooseYourView compact className="mt-8 max-w-[560px]" />
          <div data-board-reveal className="mt-6 flex flex-wrap gap-3">
            {hasSeats ? (
              <>
                <button onClick={chooseSeat} className="btn-ghost rounded-full px-4 py-2.5 text-[12.5px]">
                  Try another seat
                </button>
                {upgrade && (
                  <button
                    onClick={() => {
                      dispatch({ type: "setSeats", seats: upgrade.seats });
                      dispatch({ type: "activeCabin", cabin: "premium" });
                    }}
                    className="btn-ghost inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-[12.5px]"
                  >
                    Upgrade to Premium <span className="font-mono text-ember">+${usd(upgrade.delta)}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </>
            ) : (
              <button onClick={chooseSeat} className="btn-ember inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[13px] font-medium">
                Choose your seat <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* summary panel */}
        <form
          data-board-reveal
          onSubmit={(e) => {
            e.preventDefault();
            reserve();
          }}
          className="glass rounded-2xl p-5 md:p-7 lg:col-span-5"
          aria-label="Booking summary"
          noValidate
        >
          <div className="flex items-baseline justify-between">
            <h3 className="font-serif text-3xl">Summary</h3>
            <span className="font-mono text-[10.5px] text-ivory/50">{state.flight.number}</span>
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 text-[13px]">
            <Row k="Route" v={`${getAirport(state.origin).city} → ${getAirport(state.destination).city}`} />
            <Row k="Departs" v={`${weekdayDayMonth(state.departDate)} · ${state.flight.depart}`} />
            <Row k="Arrives" v={`${state.flight.arrive} local${state.flight.arriveDayOffset ? " (+1)" : ""}`} />
            <Row k="Return" v={state.returnDate ? dayMonth(state.returnDate) : "One way"} />
            <Row k="Cabin" v={fare.cabin.name} />
            <Row k={state.selectedSeats.length > 1 ? "Seats" : "Seat"} v={hasSeats ? seatsLabel : "Not chosen"} accent={!hasSeats} />
          </dl>

          <fieldset className="mt-6 border-t border-white/10 pt-5">
            <legend className="eyebrow text-[9px] text-ivory/45">Guests · as on passport</legend>
            <div className="mt-3 space-y-2.5">
              {state.travellers.map((t, i) => (
                <div key={i} className="grid grid-cols-2 gap-2">
                  {(["firstName", "lastName"] as const).map((f) => {
                    const bad = tried && !t[f].trim();
                    return (
                      <label key={f} className="block">
                        <span className="sr-only">
                          Guest {i + 1} {f === "firstName" ? "first name" : "last name"}
                        </span>
                        <input
                          value={t[f]}
                          onChange={(e) => dispatch({ type: "traveller", index: i, patch: { [f]: e.target.value } })}
                          placeholder={`${f === "firstName" ? "First" : "Last"} name${n > 1 ? ` · ${i + 1}` : ""}`}
                          autoComplete={i === 0 ? (f === "firstName" ? "given-name" : "family-name") : "off"}
                          aria-invalid={bad}
                          className={`w-full rounded-lg border bg-white/[0.04] px-3 py-2.5 text-[13.5px] outline-none transition-colors placeholder:text-ivory/30 focus:border-champagne/60 ${
                            bad ? "border-ember/70" : "border-white/10"
                          }`}
                        />
                      </label>
                    );
                  })}
                </div>
              ))}
            </div>
          </fieldset>

          <div className="mt-6 space-y-2 border-t border-white/10 pt-5 font-mono text-[12px]">
            <Line k={`Outbound · ${n} guest${n > 1 ? "s" : ""}`} v={money(fare.outbound)} />
            {state.returnDate && <Line k="Return · same cabin" v={money(fare.inbound)} />}
            <Line k="Taxes & carrier fees" v={money(fare.taxes)} />
            <div className="flex items-baseline justify-between pt-3">
              <span className="font-sans text-sm text-ivory/70">Total</span>
              <AnimatePresence mode="popLayout">
                <motion.span
                  key={fare.total}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="font-serif text-4xl text-champagne"
                >
                  ${usd(fare.total)}
                </motion.span>
              </AnimatePresence>
            </div>
          </div>

          {tried && (!hasSeats || !namesOk) && (
            <p className="mt-3 text-[12px] text-ember" role="alert">
              {!hasSeats ? "Choose a seat on the map first." : "Add each guest's first and last name."}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="btn-ember mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-[14px] font-medium"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {hasSeats ? `Reserve ${seatsLabel} · $${usd(fare.total)}` : "Reserve"}
          </button>
          <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-ivory/45">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Demonstration only. Fares are illustrative, no reservation is made with any airline and no payment is taken.
          </p>
        </form>
      </div>

      <ConfirmationFilm />
    </section>
  );
}

function Row({ k, v, accent }: { k: string; v: string; accent?: boolean }) {
  return (
    <div>
      <dt className="eyebrow text-[8.5px] text-ivory/40">{k}</dt>
      <dd className={`mt-0.5 ${accent ? "text-ember" : "text-ivory"}`}>{v}</dd>
    </div>
  );
}

function Line({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between text-ivory/70">
      <span>{k}</span>
      <span className="text-ivory">{v}</span>
    </div>
  );
}

