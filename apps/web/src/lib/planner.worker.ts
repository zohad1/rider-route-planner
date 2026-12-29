import { type Point, Roads, readTown, Search, type Spot, type Trip } from '@rider/route';

export interface Question {
  number: number;
  from: Point;
  end: Point | null;
  /** Seconds at each door. */
  stay: number;
  stops: { id: string; at: Point /** Seconds from now. */; until: number | null }[];
}
export interface Answer {
  number: number;
  order: string[];
  /** Seconds from now, when each stop is reached. */
  reached: number[];
  /** Metres on the way to each stop. */
  metres: number[];
  /** All seconds and metres, with the way back. */
  seconds: number;
  long: number;
  late: number;
  /** Stops that no road leads to. */
  lost: string[];
  /** Degrees north and east, one after the other. */
  line: Float64Array;
  /** Is the search over? */
  done: boolean;
}

/** Milliseconds. After this, a longer search hardly ever finds something better. */
const TIME = 1200;
const pause = () => new Promise((next) => setTimeout(next));

let roads: Roads | null = null;
let current = 0;
/** The ways of the last question. After each delivery, most of them are asked for again. */
let known = new Map<string, Map<string, Trip>>();
let last: string[] = [];

const keyOf = ({ at }: Spot) => `${at.lat},${at.lon}`;

function tripsBetween(all: Roads, spots: Spot[]): Trip[][] {
  const keys = spots.map(keyOf);
  const next = new Map<string, Map<string, Trip>>();
  const rows = spots.map((spot, i) => {
    const key = keys[i] as string;
    const old = known.get(key);
    const row = keys.map((one) => old?.get(one));
    const trips = row.every((one) => one) ? (row as Trip[]) : all.tripsFrom(spot, spots);
    next.set(key, new Map(trips.map((trip, k) => [keys[k] as string, trip])));
    return trips;
  });
  known = next;
  return rows;
}

self.onmessage = async ({ data }: MessageEvent<Uint8Array | Question>) => {
  if (data instanceof Uint8Array) {
    roads = new Roads(readTown(data));
    known = new Map();
    return;
  }
  if (!roads) return;
  const { number, from, end, stay, stops } = data;
  current = number;
  const start = roads.spotAt(from);
  const goal = end && roads.spotAt(end);
  const found = stops.map((stop) => ({ ...stop, spot: roads?.spotAt(stop.at) ?? null }));
  const good = found.filter((one) => one.spot);
  const lost = found.filter((one) => !one.spot).map(({ id }) => id);
  if (!start) {
    const none = { order: [], reached: [], metres: [], seconds: 0, long: 0, late: 0 };
    const all = stops.map(({ id }) => id);
    postMessage({
      number,
      ...none,
      lost: all,
      line: new Float64Array(),
      done: true,
    } satisfies Answer);
    return;
  }
  const spots = [start, ...good.map(({ spot }) => spot as Spot), ...(goal ? [goal] : [])];
  const trips = tripsBetween(roads, spots);
  const ids = ['', ...good.map(({ id }) => id)];
  // The order from before is the first try, so that it does not change without a reason.
  const before = last.map((id) => ids.indexOf(id)).filter((i) => i > 0);
  const search = new Search(
    {
      times: trips.map((row) => row.map(({ seconds }) => seconds)),
      stay: spots.map((_, i) => (i > 0 && i <= good.length ? stay : 0)),
      until: spots.map((_, i) => good[i - 1]?.until ?? null),
      start: 0,
      end: goal ? spots.length - 1 : null,
    },
    number + 1,
    before.length === good.length ? before : undefined,
  );
  const tell = (done: boolean) => {
    const { order, reached, seconds, late } = search.plan;
    last = order.map((i) => ids[i] as string);
    const stations = [0, ...order, ...(goal ? [spots.length - 1] : [])];
    const legs = stations.slice(1).map((to, k) => trips[stations[k] as number]?.[to] as Trip);
    const line = legs.flatMap((leg) => leg.way()).flatMap(({ lat, lon }) => [lat, lon]);
    const metres = legs.map((leg) => leg.metres);
    postMessage({
      number,
      order: last,
      reached,
      metres,
      seconds,
      long: metres.reduce((a, b) => a + b, 0),
      late,
      lost,
      line: Float64Array.from(line),
      done,
    } satisfies Answer);
  };
  const begin = performance.now();
  tell(false);
  while (performance.now() - begin < TIME && good.length > 2) {
    search.run(8);
    await pause();
    // Somebody has changed the day in the meantime.
    if (current !== number) return;
  }
  tell(true);
};
