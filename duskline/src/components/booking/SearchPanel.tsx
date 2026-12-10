"use client";

import { useState } from "react";
import { ArrowLeftRight, Loader2, Sparkle } from "lucide-react";
import { AirportField, CabinField, DateField, GuestsField } from "./SearchFields";
import { FlightResults } from "./FlightResults";
import { searchFlights, type Flight } from "@/lib/api";
import { useTodayISO } from "@/lib/today";
import { paxTotal, useBooking } from "@/store/booking";

export function SearchPanel() {
  const { state, dispatch } = useBooking();
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<Flight[] | null>(null);
  const today = useTodayISO() || state.departDate;

  async function discover() {
    setLoading(true);
    const flights = await searchFlights({
      origin: state.origin,
      destination: state.destination,
      departDate: state.departDate,
      returnDate: state.returnDate,
      passengers: paxTotal(state.pax),
      cabin: state.cabinClass,
    });
    setLoading(false);
    setResults(flights);
  }

  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          discover();
        }}
        className="glass relative w-full max-w-[720px] rounded-2xl p-2.5 md:p-3"
        aria-label="Search Duskline flights"
      >
        <div className="grid grid-cols-2 gap-x-1 md:grid-cols-[1fr_auto_1fr_1fr_1fr_0.8fr_1fr]">
          <AirportField title="From" value={state.origin} exclude={state.destination} onChange={(c) => dispatch({ type: "route", origin: c })} />
          <button
            type="button"
            onClick={() => dispatch({ type: "swap" })}
            aria-label="Swap origin and destination"
            className="absolute left-1/2 top-[38px] z-10 grid h-7 w-7 -translate-x-1/2 place-items-center rounded-full border border-white/10 bg-midnight/80 text-ember transition-transform duration-500 hover:rotate-180 md:static md:mt-6 md:h-8 md:w-8 md:translate-x-0 md:self-start"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
          </button>
          <AirportField title="To" value={state.destination} exclude={state.origin} onChange={(c) => dispatch({ type: "route", destination: c })} />
          <DateField title="Depart" value={state.departDate} min={today} onChange={(d) => d && dispatch({ type: "dates", departDate: d })} />
          <DateField
            title="Return"
            optional
            value={state.returnDate}
            min={state.departDate}
            onChange={(d) => dispatch({ type: "dates", returnDate: d })}
          />
          <GuestsField value={state.pax} onChange={(p) => dispatch({ type: "pax", pax: p })} />
          <CabinField value={state.cabinClass} onChange={(c) => dispatch({ type: "cabinClass", cabin: c })} />
        </div>
        <div className="mt-2 flex items-center justify-between gap-3 border-t border-white/[0.07] px-1.5 pt-3">
          <button
            type="submit"
            disabled={loading}
            className="btn-ember inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[13px] font-medium"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Discover Flights
            {!loading && <Sparkle className="h-3.5 w-3.5" />}
          </button>
          <span className="hidden text-right text-[11px] leading-tight text-ivory/45 sm:block">
            Fares shown are for demonstration.
            <br />
            No booking is made until you confirm.
          </span>
        </div>
      </form>
      <FlightResults flights={results} onClose={() => setResults(null)} />
    </>
  );
}
