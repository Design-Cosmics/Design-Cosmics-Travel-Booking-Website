import type { Reservation } from "@/lib/api";

const KEY = "duskline:demo-reservations";

export function loadReservations(): Reservation[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "[]") as Reservation[];
  } catch {
    return [];
  }
}

export function saveReservation(r: Reservation) {
  const all = loadReservations();
  sessionStorage.setItem(KEY, JSON.stringify([r, ...all].slice(0, 10)));
}
