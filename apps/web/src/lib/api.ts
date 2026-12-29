import { apart, type Point } from '@rider/route';
import { listTowns, type Stop, saveTown, type TownFile } from './store.ts';

/** Kilometres around the middle of a map. */
export const SIZES = [4, 7, 10, 15] as const;

async function failed(answer: Response): Promise<never> {
  const body = await answer.json().catch(() => null);
  throw new Error(body?.error?.message ?? 'That did not work. Try again in a minute.');
}

/** The smallest map with all these places on it. If they are too far apart, the largest one. */
export function mapFor(places: readonly Point[]): { middle: Point; km: number } {
  const [lats, lons] = [places.map(({ lat }) => lat), places.map(({ lon }) => lon)];
  const half = (all: number[]) => (Math.min(...all) + Math.max(...all)) / 2;
  const round = (value: number) => Math.round(value * 100) / 100;
  const middle = { lat: round(half(lats)), lon: round(half(lons)) };
  // The best way often goes around the outside, so there have to be some more roads.
  const far = Math.max(...places.map((one) => apart(one, middle))) / 1000 + 1.5;
  return { middle, km: SIZES.find((size) => size >= far) ?? SIZES[SIZES.length - 1] ?? 15 };
}

const covers = ({ middle, km }: TownFile, places: readonly Point[]) =>
  places.every((one) => apart(one, middle) < km * 1000 - 500);

/** A map that is on the phone already. */
export async function keptFor(places: readonly Point[]): Promise<TownFile | null> {
  const towns = (await listTowns()).filter((town) => town.km > 0 && covers(town, places));
  return towns.sort((a, b) => a.km - b.km)[0] ?? null;
}

export async function loadTown(middle: Point, km: number): Promise<TownFile> {
  const [lat, lon] = [middle.lat.toFixed(2), middle.lon.toFixed(2)];
  const answer = await fetch(`/api/towns/${lat}/${lon}/${km}`).catch(() => {
    throw new Error('There is no internet. The map has to be loaded once.');
  });
  if (!answer.ok) return failed(answer);
  const file = new Uint8Array(await answer.arrayBuffer());
  const town = {
    id: `${lat}/${lon}/${km}`,
    file,
    middle: { lat: Number(lat), lon: Number(lon) },
    km,
  };
  await saveTown(town);
  return town;
}

/** Opens the short links of stops. Those that cannot be opened keep their link. */
export async function openLinks(stops: readonly Stop[]): Promise<Stop[]> {
  const links = [...new Set(stops.flatMap(({ link }) => link ?? []))].slice(0, 40);
  if (!links.length) return [...stops];
  try {
    const answer = await fetch('/api/places', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ links }),
    });
    if (!answer.ok) return [...stops];
    const { places } = (await answer.json()) as { places: (Point | null)[] };
    return stops.map((stop) => {
      const at = stop.link ? (places[links.indexOf(stop.link)] ?? null) : null;
      return at ? { ...stop, at, link: null } : stop;
    });
  } catch {
    return [...stops];
  }
}
