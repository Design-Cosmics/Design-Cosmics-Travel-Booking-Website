"use client";

import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from "react";
import {
  generateFlights,
  getCabin,
  OBSERVATORY_MAX_GUESTS,
  type CabinId,
  type Flight,
  type Reservation,
  type Seat,
} from "@/lib/api";
import { parseISO, toISO } from "@/lib/format";

export type Pax = { adults: number; children: number };
export type Traveller = { firstName: string; lastName: string };
export type Step = 1 | 2 | 3 | 4;

export type BookingState = {
  origin: string;
  destination: string;
  departDate: string;
  returnDate: string | null;
  pax: Pax;
  cabinClass: CabinId;
  flight: Flight;
  activeCabin: CabinId;
  seatMode: boolean;
  selectedSeats: Seat[];
  travellers: Traveller[];
  email: string;
  reservation: Reservation | null;
  step: Step;
  notice: string | null;
};

type Action =
  | { type: "route"; origin?: string; destination?: string }
  | { type: "swap" }
  | { type: "dates"; departDate?: string; returnDate?: string | null }
  | { type: "pax"; pax: Pax }
  | { type: "cabinClass"; cabin: CabinId }
  | { type: "flight"; flight: Flight }
  | { type: "activeCabin"; cabin: CabinId }
  | { type: "seatMode"; on: boolean; cabin?: CabinId }
  | { type: "toggleSeat"; seat: Seat }
  | { type: "setSeats"; seats: Seat[] }
  | { type: "traveller"; index: number; patch: Partial<Traveller> }
  | { type: "email"; email: string }
  | { type: "reservation"; reservation: Reservation | null }
  | { type: "step"; step: Step }
  | { type: "notice"; notice: string | null }
  | { type: "init"; today: string };

export const paxTotal = (p: Pax) => p.adults + p.children;

function fitTravellers(list: Traveller[], n: number): Traveller[] {
  const out = list.slice(0, n);
  while (out.length < n) out.push({ firstName: "", lastName: "" });
  return out;
}

function reducer(s: BookingState, a: Action): BookingState {
  switch (a.type) {
    case "route": {
      const origin = a.origin ?? s.origin;
      const destination = a.destination ?? s.destination;
      return { ...s, origin, destination };
    }
    case "swap":
      return { ...s, origin: s.destination, destination: s.origin };
    case "dates": {
      const departDate = a.departDate ?? s.departDate;
      let returnDate = a.returnDate === undefined ? s.returnDate : a.returnDate;
      if (returnDate && returnDate <= departDate) returnDate = null;
      return { ...s, departDate, returnDate };
    }
    case "pax": {
      const n = paxTotal(a.pax);
      const isObs = s.selectedSeats[0]?.cabin === "observatory";
      const selectedSeats = isObs
        ? n > OBSERVATORY_MAX_GUESTS
          ? []
          : s.selectedSeats
        : s.selectedSeats.slice(-n);
      return { ...s, pax: a.pax, selectedSeats, travellers: fitTravellers(s.travellers, n) };
    }
    case "cabinClass":
      return { ...s, cabinClass: a.cabin, activeCabin: a.cabin };
    case "flight":
      return {
        ...s,
        flight: a.flight,
        origin: a.flight.origin,
        destination: a.flight.destination,
        departDate: a.flight.date,
        selectedSeats: [],
      };
    case "activeCabin":
      return { ...s, activeCabin: a.cabin };
    case "seatMode":
      return { ...s, seatMode: a.on, activeCabin: a.cabin ?? s.activeCabin, step: a.on ? 3 : s.step };
    case "toggleSeat": {
      const seat = a.seat;
      if (seat.status === "taken") return s;
      const n = paxTotal(s.pax);
      if (seat.cabin === "observatory" && n > OBSERVATORY_MAX_GUESTS) {
        return { ...s, notice: `The Observatory hosts up to ${OBSERVATORY_MAX_GUESTS} guests per booking.` };
      }
      const exists = s.selectedSeats.some((x) => x.id === seat.id && x.cabin === seat.cabin);
      if (exists) {
        return { ...s, selectedSeats: s.selectedSeats.filter((x) => !(x.id === seat.id && x.cabin === seat.cabin)) };
      }
      const sameCabin = s.selectedSeats.filter((x) => x.cabin === seat.cabin);
      const limit = seat.cabin === "observatory" ? 1 : n;
      const next = [...sameCabin, seat].slice(-limit);
      return { ...s, selectedSeats: next, notice: null };
    }
    case "setSeats":
      return { ...s, selectedSeats: a.seats };
    case "traveller": {
      const travellers = s.travellers.map((t, i) => (i === a.index ? { ...t, ...a.patch } : t));
      return { ...s, travellers };
    }
    case "email":
      return { ...s, email: a.email };
    case "reservation":
      return { ...s, reservation: a.reservation };
    case "step":
      return s.step === a.step ? s : { ...s, step: a.step };
    case "notice":
      return { ...s, notice: a.notice };
    case "init": {
      if (s.departDate >= a.today && s.flight.date === s.departDate && s.departDate !== PLACEHOLDER_DATE) return s;
      const departDate = defaultDepart(a.today);
      const flight = generateFlights(s.origin, s.destination, departDate)[0];
      return { ...s, departDate, flight, selectedSeats: [] };
    }
  }
}

/** Deterministic date used for the prerender; replaced on the client at mount. */
const PLACEHOLDER_DATE = "2026-12-25";

/** The Friday at least two weeks out — a Duskline evening. */
function defaultDepart(todayISO: string) {
  const d = parseISO(todayISO);
  d.setDate(d.getDate() + 14 + ((5 - d.getDay() + 7) % 7));
  return toISO(d);
}

function initialState(): BookingState {
  const departDate = PLACEHOLDER_DATE;
  const flight = generateFlights("BOM", "LHR", departDate)[0];
  return {
    origin: "BOM",
    destination: "LHR",
    departDate,
    returnDate: null,
    pax: { adults: 1, children: 0 },
    cabinClass: "economy",
    flight,
    activeCabin: "economy",
    seatMode: false,
    selectedSeats: [],
    travellers: [{ firstName: "", lastName: "" }],
    email: "",
    reservation: null,
    step: 1,
    notice: null,
  };
}

type Ctx = { state: BookingState; dispatch: React.Dispatch<Action> };
const BookingContext = createContext<Ctx | null>(null);

export function BookingProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, initialState);
  useEffect(() => dispatch({ type: "init", today: toISO(new Date()) }), []);
  const value = useMemo(() => ({ state, dispatch }), [state]);
  return <BookingContext.Provider value={value}>{children}</BookingContext.Provider>;
}

export function useBooking() {
  const ctx = useContext(BookingContext);
  if (!ctx) throw new Error("useBooking must be used inside BookingProvider");
  return ctx;
}

/** Fare breakdown for the current selection. Demo pricing only. */
export function computeFare(s: BookingState) {
  const n = paxTotal(s.pax);
  const cabinId = s.selectedSeats[0]?.cabin ?? s.activeCabin;
  const cabin = getCabin(cabinId);
  const base = Math.round((cabin.from * s.flight.fareFactor) / 5) * 5;
  let outbound: number;
  if (cabinId === "observatory") {
    outbound = s.selectedSeats[0]?.price ?? base;
  } else {
    const seatSum = s.selectedSeats.reduce((t, x) => t + x.price, 0);
    outbound = seatSum + Math.max(0, n - s.selectedSeats.length) * base;
  }
  const inbound = s.returnDate ? (cabinId === "observatory" ? base : base * n) : 0;
  const legs = s.returnDate ? 2 : 1;
  const taxes = Math.round((outbound + inbound) * 0.06) + 58 * n * legs;
  return { cabin, base, outbound, inbound, taxes, total: outbound + inbound + taxes, pax: n };
}
