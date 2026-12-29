/** Degrees north and east, as on every map. */
export interface Point {
  lat: number;
  lon: number;
}

/** Metres in one degree of latitude. */
export const DEGREE = 111_195;

export const shrink = (lat: number) => Math.cos((lat * Math.PI) / 180);

/** Metres between two places in the same city. The bend of the earth does not matter there. */
export function apart(a: Point, b: Point): number {
  const x = (a.lon - b.lon) * shrink((a.lat + b.lat) / 2);
  return Math.hypot(a.lat - b.lat, x) * DEGREE;
}

export const isPoint = ({ lat, lon }: Point) =>
  Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 85 && Math.abs(lon) <= 180;
