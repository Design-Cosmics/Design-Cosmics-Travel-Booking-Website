/**
 * MOCK BOOKING SERVICE
 * --------------------------------------------------------------------------
 * Stands in for an airline backend. Nothing here contacts a real reservation
 * system, and no payment is taken. Replace these functions with real API
 * calls (see src/lib/api.ts) to connect a backend.
 */
import { generateFlights, type Flight } from "./flights";
import { buildSeatMap, type Seat } from "./seats";
import type { CabinId } from "./cabins";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type SearchQuery = {
  origin: string;
  destination: string;
  departDate: string;
  returnDate: string | null;
  passengers: number;
  cabin: CabinId;
};

export async function searchFlights(q: SearchQuery): Promise<Flight[]> {
  await wait(700);
  if (q.origin === q.destination) return [];
  return generateFlights(q.origin, q.destination, q.departDate);
}

export function getSeatMap(flight: Flight, cabin: CabinId): Seat[] {
  return buildSeatMap(flight.id, cabin, flight.fareFactor);
}

export type ReservationRequest = {
  flight: Flight;
  seats: Seat[];
  passengers: { firstName: string; lastName: string }[];
  email: string;
  returnDate: string | null;
  total: number;
};

export type Reservation = {
  reference: string;
  createdAt: string;
  request: ReservationRequest;
  demo: true;
};

export async function createReservation(req: ReservationRequest): Promise<Reservation> {
  await wait(1400);
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let ref = "";
  for (let i = 0; i < 6; i++) ref += alphabet[Math.floor(Math.random() * alphabet.length)];
  return { reference: ref, createdAt: new Date().toISOString(), request: req, demo: true };
}
