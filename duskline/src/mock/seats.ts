/**
 * MOCK DATA — deterministic seat maps.
 * Availability is generated from a seeded PRNG keyed on the flight id, so the
 * same flight always shows the same occupied seats.
 */
import { CABINS, type Cabin, type CabinId } from "./cabins";

export type SeatStatus = "open" | "taken";
export type SeatPosition = "window" | "aisle" | "middle" | "suite";

export type Seat = {
  id: string;
  row: number;
  letter: string;
  cabin: CabinId;
  status: SeatStatus;
  position: SeatPosition;
  price: number;
  note: string;
};

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function positionOf(cabin: Cabin, letter: string): SeatPosition {
  if (cabin.id === "observatory") return "suite";
  const seats = cabin.letters;
  const i = seats.indexOf(letter);
  if (i === 0 || i === seats.length - 1) return "window";
  if (seats[i - 1] === "" || seats[i + 1] === "") return "aisle";
  return "middle";
}

function priceOf(cabin: Cabin, pos: SeatPosition, row: number, fareFactor: number): number {
  let p = cabin.from * fareFactor;
  if (pos === "window") p += cabin.id === "economy" ? 40 : cabin.id === "premium" ? 80 : 250;
  if (pos === "aisle" && cabin.id === "economy") p += 15;
  const firstRow = cabin.rows[0];
  if (cabin.id === "economy" && (row === firstRow || row === 45)) p += 60;
  return Math.round(p / 5) * 5;
}

function noteOf(cabin: Cabin, pos: SeatPosition, letter: string, row: number): string {
  if (cabin.id === "observatory") return "Upper deck · star dome";
  if (cabin.id === "economy" && (row === cabin.rows[0] || row === 45)) return "extra legroom";
  if (pos === "window") return letter === "A" ? "sunset side" : "night side";
  if (pos === "aisle") return "aisle access";
  return "centre section";
}

export function buildSeatMap(flightId: string, cabinId: CabinId, fareFactor = 1): Seat[] {
  const cabin = CABINS.find((c) => c.id === cabinId)!;
  const rand = mulberry32(hashString(flightId + cabinId));
  const seats: Seat[] = [];
  for (const row of cabin.rows) {
    for (const letter of cabin.letters) {
      if (!letter) continue;
      const position = positionOf(cabin, letter);
      const id = cabin.id === "observatory" ? "Suite" : `${row}${letter}`;
      seats.push({
        id,
        row,
        letter,
        cabin: cabin.id,
        status: rand() < cabin.occupancy ? "taken" : "open",
        position,
        price: priceOf(cabin, position, row, fareFactor),
        note: noteOf(cabin, position, letter, row),
      });
    }
  }
  return seats;
}

export const countOpen = (seats: Seat[]) => seats.filter((s) => s.status === "open").length;
