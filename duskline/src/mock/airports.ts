/**
 * MOCK DATA — airports served by the demo.
 * Coordinates are used to estimate block times; utcOffset (hours, winter) to
 * derive local arrival times. Not an authoritative schedule source.
 */
export type Airport = {
  code: string;
  city: string;
  name: string;
  lat: number;
  lon: number;
  utcOffset: number;
};

export const AIRPORTS: Airport[] = [
  { code: "BOM", city: "Mumbai", name: "Chhatrapati Shivaji Maharaj Intl", lat: 19.09, lon: 72.87, utcOffset: 5.5 },
  { code: "LHR", city: "London", name: "Heathrow", lat: 51.47, lon: -0.45, utcOffset: 0 },
  { code: "DXB", city: "Dubai", name: "Dubai International", lat: 25.25, lon: 55.36, utcOffset: 4 },
  { code: "JFK", city: "New York", name: "John F. Kennedy Intl", lat: 40.64, lon: -73.78, utcOffset: -5 },
  { code: "CDG", city: "Paris", name: "Charles de Gaulle", lat: 49.01, lon: 2.55, utcOffset: 1 },
  { code: "SIN", city: "Singapore", name: "Changi", lat: 1.36, lon: 103.99, utcOffset: 8 },
  { code: "HND", city: "Tokyo", name: "Haneda", lat: 35.55, lon: 139.78, utcOffset: 9 },
  { code: "DEL", city: "Delhi", name: "Indira Gandhi Intl", lat: 28.56, lon: 77.1, utcOffset: 5.5 },
  { code: "SYD", city: "Sydney", name: "Kingsford Smith", lat: -33.94, lon: 151.18, utcOffset: 11 },
  { code: "LAX", city: "Los Angeles", name: "Los Angeles Intl", lat: 33.94, lon: -118.41, utcOffset: -8 },
];

/** Historic city names used in the brand's eyebrow copy. */
export const POETIC_CITY: Record<string, string> = { BOM: "Bombay" };

export function getAirport(code: string): Airport {
  return AIRPORTS.find((a) => a.code === code) ?? AIRPORTS[0];
}

/** Great-circle distance in km. */
export function distanceKm(a: Airport, b: Airport): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
