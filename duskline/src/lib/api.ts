/**
 * The single seam between the UI and booking data.
 * Today it re-exports the in-browser mock service; swap these exports for a
 * real airline/NDC client without touching any component.
 */
export { searchFlights, getSeatMap, createReservation } from "@/mock/service";
export type { SearchQuery, Reservation, ReservationRequest } from "@/mock/service";
export type { Flight } from "@/mock/flights";
export type { Seat } from "@/mock/seats";
export { countOpen } from "@/mock/seats";
export { CABINS, getCabin, OBSERVATORY_MAX_GUESTS } from "@/mock/cabins";
export type { Cabin, CabinId } from "@/mock/cabins";
export { AIRPORTS, getAirport, POETIC_CITY } from "@/mock/airports";
export type { Airport } from "@/mock/airports";
export { generateFlights } from "@/mock/flights";
