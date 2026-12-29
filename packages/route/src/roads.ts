import type { Point } from './geo.ts';

/** A road as it comes from a map: its corners in order. */
export interface Road {
  name: string;
  kind: Kind;
  /** 1: only in the order of the corners, -1: only against it, 0: both. */
  oneway: -1 | 0 | 1;
  /** Numbers of the corners. Roads that share one are connected there. */
  nodes: number[];
}

/** Kilometres an hour of a motorbike in a city, with crossings and people on the way. */
export const SPEEDS = {
  trunk: 45,
  primary: 38,
  secondary: 32,
  tertiary: 28,
  unclassified: 22,
  residential: 18,
  living_street: 12,
  service: 11,
} as const;
export type Kind = keyof typeof SPEEDS;
export const KINDS = Object.keys(SPEEDS) as Kind[];

export interface Town {
  roads: Road[];
  corners: Map<number, Point>;
  /** Parts of the town that have a name, such as G-9/1. */
  places: { name: string; at: Point }[];
}

const isKind = (text: string): text is Kind => Object.hasOwn(SPEEDS, text);

/** The question for a map server of OpenStreetMap: roads for motorbikes, and names of areas. */
export function roadsAround({ lat, lon }: Point, metres: number): string {
  const round = `(around:${Math.round(metres)},${lat.toFixed(4)},${lon.toFixed(4)})`;
  const kinds = KINDS.flatMap((one) =>
    ['trunk', 'primary', 'secondary', 'tertiary'].includes(one) ? [one, `${one}_link`] : [one],
  );
  // No motorways: motorbikes are not allowed on them.
  return `[out:json][timeout:90];(way[highway~"^(${kinds.join('|')})$"][access!~"^(private|no)$"]${round};)->.r;.r out body qt;node(w.r);out skel qt;node[place][name]${round};out body qt;`;
}

interface Element {
  type?: unknown;
  id?: unknown;
  lat?: unknown;
  lon?: unknown;
  nodes?: unknown;
  tags?: Record<string, string>;
}

/** Reads the answer. What cannot be a road is left out. */
export function townOf(answer: unknown): Town {
  const { elements } = (answer ?? {}) as { elements?: Element[] };
  if (!Array.isArray(elements)) throw new Error('This is not an answer from a map server.');
  const town: Town = { roads: [], corners: new Map(), places: [] };
  for (const { type, id, lat, lon, nodes, tags } of elements) {
    const name = tags?.['name:en'] ?? tags?.name ?? '';
    if (type === 'node' && typeof lat === 'number' && typeof lon === 'number') {
      if (tags?.place && name) town.places.push({ name, at: { lat, lon } });
      else town.corners.set(id as number, { lat, lon });
    } else if (type === 'way' && Array.isArray(nodes)) {
      const kind = (tags?.highway ?? '').replace('_link', '');
      if (!isKind(kind)) continue;
      const only = tags?.['oneway:motorcycle'] ?? tags?.oneway;
      const round = tags?.junction === 'roundabout';
      const oneway = only === '-1' ? -1 : only === 'yes' || only === '1' || round ? 1 : 0;
      town.roads.push({ name, kind, oneway, nodes: nodes as number[] });
    }
  }
  return town;
}
