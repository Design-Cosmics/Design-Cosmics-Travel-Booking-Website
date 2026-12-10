/**
 * MOCK DATA — evening departures generated for any route and date.
 * Every Duskline flight is timed to leave around sunset.
 */
import { distanceKm, getAirport } from "./airports";
import { hashString } from "./seats";

export type Flight = {
  id: string;
  number: string;
  origin: string;
  destination: string;
  /** ISO date (yyyy-mm-dd) of departure, origin local time. */
  date: string;
  depart: string; // HH:mm local
  arrive: string; // HH:mm local at destination
  arriveDayOffset: number;
  boards: string;
  gate: string;
  durationMin: number;
  sunset: string;
  fareFactor: number;
  aircraft: string;
};

const pad = (n: number) => String(n).padStart(2, "0");
const toHHMM = (mins: number) => {
  const m = ((mins % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
};

const SLOTS = [
  { dep: 18 * 60 + 40, factor: 1 },
  { dep: 19 * 60 + 25, factor: 0.94 },
  { dep: 20 * 60 + 10, factor: 1.08 },
];

export function generateFlights(origin: string, destination: string, date: string): Flight[] {
  const a = getAirport(origin);
  const b = getAirport(destination);
  const km = distanceKm(a, b);
  const durationMin = Math.max(75, Math.round((km / 780) * 60 / 5) * 5 + 35);
  const seed = hashString(origin + destination);
  return SLOTS.map((slot, i) => {
    const number = `DN ${100 + ((seed + i * 4) % 60) + i * 4}`;
    const arriveAbs = slot.dep + durationMin + Math.round((b.utcOffset - a.utcOffset) * 60);
    return {
      id: `${number.replace(" ", "")}-${date}`,
      number,
      origin,
      destination,
      date,
      depart: toHHMM(slot.dep),
      arrive: toHHMM(arriveAbs),
      arriveDayOffset: Math.floor(arriveAbs / 1440),
      boards: toHHMM(slot.dep - 35),
      gate: `${1 + ((seed >>> (i + 2)) % 9)}${"ABC"[(seed >>> i) % 3]}`,
      durationMin,
      sunset: toHHMM(18 * 60 + 9 + i * 3),
      fareFactor: slot.factor,
      aircraft: "Duskline DX-9 “Vesper”",
    };
  });
}
