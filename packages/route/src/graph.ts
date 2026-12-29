import { apart, DEGREE, type Point, shrink } from './geo.ts';
import { KINDS, type Kind, SPEEDS, type Town } from './roads.ts';

/** All roads of a town in a few long lists of numbers, which can be stored as they are. */
export interface Packed {
  /** Corners of the roads: degrees north and east, one after the other. */
  corners: Float64Array;
  /** Where the corners of each road begin in `line`, with the end as the last one. */
  starts: Uint32Array;
  line: Uint32Array;
  kinds: Uint8Array;
  oneway: Int8Array;
  /** Which of `names` each road has. */
  named: Uint32Array;
  names: string[];
  places: Town['places'];
}

export function pack({ roads, corners, places }: Town): Packed {
  const numbers = new Map<number, number>();
  const where: number[] = [];
  const line: number[] = [];
  const starts: number[] = [];
  const names = new Map<string, number>([['', 0]]);
  const kept: Town['roads'] = [];
  for (const road of roads) {
    const its = road.nodes.filter((id) => corners.has(id));
    if (its.length < 2) continue;
    kept.push(road);
    starts.push(line.length);
    if (!names.has(road.name)) names.set(road.name, names.size);
    for (const id of its) {
      let number = numbers.get(id);
      if (number === undefined) {
        number = numbers.size;
        numbers.set(id, number);
        const { lat, lon } = corners.get(id) as Point;
        where.push(lat, lon);
      }
      line.push(number);
    }
  }
  starts.push(line.length);
  return {
    corners: Float64Array.from(where),
    starts: Uint32Array.from(starts),
    line: Uint32Array.from(line),
    kinds: Uint8Array.from(kept, ({ kind }) => KINDS.indexOf(kind)),
    oneway: Int8Array.from(kept, ({ oneway }) => oneway),
    named: Uint32Array.from(kept, ({ name }) => names.get(name) as number),
    names: [...names.keys()],
    places,
  };
}

/** A place on a road, between two of its corners. */
export interface Spot {
  /** Number of the piece of road, and how far along it, from 0 to 1. */
  piece: number;
  share: number;
  at: Point;
  /** Metres from the place that was asked for. */
  off: number;
}

/** Metres. Side of the squares in which roads are looked up. */
const SQUARE = 250;
/** Squares around a place that are looked at before giving up. */
const FAR = 8;
/** Kilometres an hour from the road to the door. */
const WALK = 4;

/**
 * The roads, ready to be driven on. Times are in seconds.
 *
 * A piece goes from one corner to the next. Most corners are only bends, so the pieces between two
 * crossings are one section, and a way is searched from crossing to crossing.
 */
export class Roads {
  readonly packed: Packed;
  readonly count: number;
  readonly from: Uint32Array;
  readonly to: Uint32Array;
  readonly road: Uint32Array;
  readonly metres: Float32Array;
  readonly #squares = new Map<number, number[]>();
  readonly #base: Point;
  readonly #narrow: number;

  /** For each piece its section, whether it lies against its direction, and the way before it. */
  readonly #section: Int32Array;
  readonly #turned: Uint8Array;
  readonly #before: Float32Array;
  readonly #long: number[] = [];
  /** For each section its two crossings, its pieces, and the pace in both directions. */
  readonly #ends: number[][] = [];
  readonly #its: number[][] = [];
  readonly #there: number[] = [];
  readonly #back: number[] = [];
  /** The sections at each crossing. */
  readonly #first: Uint32Array;
  readonly #leaving: Uint32Array;
  /** For each entry of `#leaving`: where it leads, and the seconds in both directions. */
  readonly #next: Uint32Array;
  readonly #outward: Float64Array;
  readonly #inward: Float64Array;
  /** Crossings from which the largest part of the town can be reached. */
  readonly #main: Uint8Array;

  constructor(packed: Packed) {
    this.packed = packed;
    const { corners, starts, line, kinds } = packed;
    this.count = corners.length / 2;
    const size = line.length - kinds.length;
    this.from = new Uint32Array(size);
    this.to = new Uint32Array(size);
    this.road = new Uint32Array(size);
    this.metres = new Float32Array(size);
    this.#base = this.cornerAt(0);
    this.#narrow = shrink(this.#base.lat);
    let piece = 0;
    for (let r = 0; r < kinds.length; r++) {
      for (let k = starts[r] as number; k < (starts[r + 1] as number) - 1; k++, piece++) {
        const [a, b] = [line[k] as number, line[k + 1] as number];
        this.from[piece] = a;
        this.to[piece] = b;
        this.road[piece] = r;
        this.metres[piece] = apart(this.cornerAt(a), this.cornerAt(b));
        this.#note(piece);
      }
    }
    this.#section = new Int32Array(size).fill(-1);
    this.#turned = new Uint8Array(size);
    this.#before = new Float32Array(size);
    const at = gathered(this.count, size, (p) => [this.from[p] as number, this.to[p] as number]);
    this.#join(at);
    const crossings = gathered(this.count, this.#ends.length, (i) => this.#ends[i] as number[]);
    [this.#first, this.#leaving] = crossings;
    const entries = this.#leaving.length;
    this.#next = new Uint32Array(entries);
    this.#outward = new Float64Array(entries);
    this.#inward = new Float64Array(entries);
    this.#direct();
    this.#main = this.#connected();
  }

  cornerAt(i: number): Point {
    const { corners } = this.packed;
    return { lat: corners[i * 2] as number, lon: corners[i * 2 + 1] as number };
  }

  /** Puts pieces together that have only a bend, or a change of the name, between them. */
  #join([first, pieces]: [Uint32Array, Uint32Array]) {
    const { kinds, oneway } = this.packed;
    // Only pieces with the same speed and the same rule for the direction can be one section.
    const pace = (p: number) =>
      3.6 / SPEEDS[KINDS[kinds[this.road[p] as number] as number] as Kind];
    const rule = (p: number, turned: boolean) =>
      (oneway[this.road[p] as number] as number) * (turned ? -1 : 1);
    const isBend = (corner: number) => {
      const k = first[corner] as number;
      if ((first[corner + 1] as number) - k !== 2) return false;
      const [p, q] = [pieces[k] as number, pieces[k + 1] as number];
      const same = rule(p, this.from[p] === corner) === rule(q, this.to[q] === corner);
      return p !== q && same && pace(p) === pace(q);
    };
    const walk = (corner: number, start: number) => {
      const id = this.#ends.length;
      const its: number[] = [];
      let [at, p, long] = [corner, start, 0];
      for (;;) {
        const turned = this.to[p] === at;
        this.#section[p] = id;
        this.#turned[p] = turned ? 1 : 0;
        this.#before[p] = long;
        long += this.metres[p] as number;
        its.push(p);
        at = (turned ? this.from[p] : this.to[p]) as number;
        if (at === corner || !isBend(at)) break;
        const k = first[at] as number;
        p = (pieces[k] === p ? pieces[k + 1] : pieces[k]) as number;
      }
      const way = rule(start, this.#turned[start] === 1);
      this.#ends.push([corner, at]);
      this.#its.push(its);
      this.#long.push(long);
      this.#there.push(way < 0 ? Number.POSITIVE_INFINITY : pace(start));
      this.#back.push(way > 0 ? Number.POSITIVE_INFINITY : pace(start));
    };
    // First from all crossings. What is left then are rings without one.
    for (const rings of [false, true]) {
      for (let corner = 0; corner < this.count; corner++) {
        if (!rings && isBend(corner)) continue;
        for (let k = first[corner] as number; k < (first[corner + 1] as number); k++) {
          if (this.#section[pieces[k] as number] === -1) walk(corner, pieces[k] as number);
        }
      }
    }
  }

  /** Writes down for each crossing where its sections lead. */
  #direct() {
    for (let corner = 0; corner < this.count; corner++) {
      for (let k = this.#first[corner] as number; k < (this.#first[corner + 1] as number); k++) {
        const id = this.#leaving[k] as number;
        const [a, b] = this.#ends[id] as [number, number];
        const long = this.#long[id] as number;
        const there = needed(this.#there[id], long);
        const back = needed(this.#back[id], long);
        this.#next[k] = a === corner ? b : a;
        this.#outward[k] = a === corner ? there : back;
        this.#inward[k] = a === corner ? back : there;
      }
    }
  }

  #squareOf({ lat, lon }: Point): [number, number] {
    const y = ((lat - this.#base.lat) * DEGREE) / SQUARE;
    const x = ((lon - this.#base.lon) * DEGREE * this.#narrow) / SQUARE;
    return [Math.floor(x) + 5000, Math.floor(y) + 5000];
  }

  #note(piece: number) {
    const [ax, ay] = this.#squareOf(this.cornerAt(this.from[piece] as number));
    const [bx, by] = this.#squareOf(this.cornerAt(this.to[piece] as number));
    for (let y = Math.min(ay, by); y <= Math.max(ay, by); y++) {
      for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) {
        const key = y * 10_000 + x;
        const there = this.#squares.get(key);
        if (there) there.push(piece);
        else this.#squares.set(key, [piece]);
      }
    }
  }

  /**
   * Crossings that can be reached from the middle of the town and from which one gets back. A road
   * behind a wall, or one that the edge of the map cuts off, is no use.
   */
  #connected(): Uint8Array {
    let best = new Uint8Array(this.count);
    const seen = new Uint8Array(this.count);
    let most = 0;
    const all = new Set(this.#ends.flat());
    for (const start of all) {
      if (most >= all.size / 2) break;
      if (seen[start]) continue;
      const [out, back] = [this.#reach(start, true), this.#reach(start, false)];
      const both = out.map((one, i) => one & (back[i] as number));
      let size = 0;
      for (let i = 0; i < this.count; i++) {
        size += both[i] as number;
        if (both[i]) seen[i] = 1;
      }
      if (size > most) [best, most] = [both, size];
    }
    return best;
  }

  #reach(start: number, forward: boolean): Uint8Array {
    const seen = new Uint8Array(this.count);
    const stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const corner = stack.pop() as number;
      for (let k = this.#first[corner] as number; k < (this.#first[corner + 1] as number); k++) {
        const next = this.#next[k] as number;
        const time = forward ? this.#outward[k] : this.#inward[k];
        if (seen[next] || time === Number.POSITIVE_INFINITY) continue;
        seen[next] = 1;
        stack.push(next);
      }
    }
    return seen;
  }

  /** The nearest place on a road that is connected with the town. */
  spotAt(point: Point): Spot | null {
    const [x, y] = this.#squareOf(point);
    let best: Spot | null = null;
    for (let ring = 0; ring <= FAR; ring++) {
      // Everything in the rings outside is farther than what was found.
      if (best && best.off < (ring - 1) * SQUARE) break;
      for (let v = y - ring; v <= y + ring; v++) {
        const step = Math.abs(v - y) === ring ? 1 : Math.max(1, 2 * ring);
        for (let u = x - ring; u <= x + ring; u += step) {
          for (const piece of this.#squares.get(v * 10_000 + u) ?? []) {
            const [a, b] = this.#ends[this.#section[piece] as number] as [number, number];
            if (!this.#main[a] || !this.#main[b]) continue;
            const spot = this.#onto(point, piece);
            if (!best || spot.off < best.off) best = spot;
          }
        }
      }
    }
    return best;
  }

  #onto(point: Point, piece: number): Spot {
    const a = this.cornerAt(this.from[piece] as number);
    const b = this.cornerAt(this.to[piece] as number);
    const [x, y] = [(b.lon - a.lon) * this.#narrow, b.lat - a.lat];
    const long = x * x + y * y;
    const along = (point.lon - a.lon) * this.#narrow * x + (point.lat - a.lat) * y;
    const share = long ? Math.min(1, Math.max(0, along / long)) : 0;
    const at = { lat: a.lat + share * (b.lat - a.lat), lon: a.lon + share * (b.lon - a.lon) };
    return { piece, share, at, off: apart(point, at) };
  }

  /** Metres from the beginning of the section to a spot. */
  #along({ piece, share }: Spot): number {
    const part = this.#turned[piece] ? 1 - share : share;
    return (this.#before[piece] as number) + part * (this.metres[piece] as number);
  }

  /**
   * The ways from one spot to all others. This is the method of Dijkstra. It ends when all spots are
   * reached.
   */
  tripsFrom(start: Spot, spots: readonly Spot[]): Trip[] {
    const times = new Float64Array(this.count).fill(Number.POSITIVE_INFINITY);
    /** The section by which each crossing was reached, or -1 for the one of the start. */
    const came = new Int32Array(this.count).fill(-1);
    const heap = new Heap(times);
    const own = this.#section[start.piece] as number;
    const [a, b] = this.#ends[own] as [number, number];
    const along = this.#along(start);
    const ahead = needed(this.#there[own], (this.#long[own] as number) - along);
    const behind = needed(this.#back[own], along);
    if (ahead < Number.POSITIVE_INFINITY) heap.put(b, ahead);
    if (behind < (times[a] as number)) heap.put(a, behind);
    const wanted = new Uint8Array(this.count);
    let open = 0;
    for (const { piece } of spots) {
      for (const corner of this.#ends[this.#section[piece] as number] as number[]) {
        if (!wanted[corner]) open += 1;
        wanted[corner] = 1;
      }
    }
    while (open) {
      const corner = heap.take();
      if (corner < 0) break;
      if (wanted[corner]) open -= 1;
      const time = times[corner] as number;
      for (let k = this.#first[corner] as number; k < (this.#first[corner + 1] as number); k++) {
        const next = this.#next[k] as number;
        const total = time + (this.#outward[k] as number);
        if (total >= (times[next] as number)) continue;
        came[next] = this.#leaving[k] as number;
        heap.put(next, total);
      }
    }
    return spots.map((spot) => this.#tripTo(start, spot, times, came));
  }

  #tripTo(start: Spot, end: Spot, times: Float64Array, came: Int32Array): Trip {
    const id = this.#section[end.piece] as number;
    const own = this.#section[start.piece] as number;
    const [a, b] = this.#ends[id] as [number, number];
    const long = this.#long[id] as number;
    const [there, back] = [this.#there[id] as number, this.#back[id] as number];
    const [from, to] = [this.#along(start), this.#along(end)];
    const byFoot = ((start.off + end.off) / WALK) * 3.6;
    const byA = (times[a] as number) + needed(there, to);
    const byB = (times[b] as number) + needed(back, long - to);
    let best = Math.min(byA, byB);
    if (own === id) {
      const step = to - from;
      const direct = step === 0 ? 0 : step > 0 ? needed(there, step) : needed(back, -step);
      if (direct <= best) {
        const way = () => [start.at, ...this.#between(id, from, to), end.at];
        return { seconds: direct + byFoot, metres: Math.abs(step), way };
      }
    }
    if (best === Number.POSITIVE_INFINITY) return NO_WAY;
    best += byFoot;
    // Back from the end to the start, one section after the other.
    const last = byA <= byB ? a : b;
    let metres = last === a ? to : long - to;
    const parts: [number, number, number][] = [[id, last === a ? 0 : long, to]];
    let corner = last;
    for (let by = came[corner] as number; by >= 0; by = came[corner] as number) {
      const [one, two] = this.#ends[by] as [number, number];
      const whole = this.#long[by] as number;
      const onward = two === corner;
      parts.push(onward ? [by, 0, whole] : [by, whole, 0]);
      metres += whole;
      corner = onward ? one : two;
    }
    const rest = this.#long[own] as number;
    // The first crossing is the end or the beginning of the own section, whichever was reached.
    const [first, second] = this.#ends[own] as [number, number];
    const ahead = needed(this.#there[own], rest - from);
    const goesOn =
      corner === second && (corner !== first || ahead <= needed(this.#back[own], from));
    parts.push([own, from, goesOn ? rest : 0]);
    metres += goesOn ? rest - from : from;
    const way = () => {
      const line = parts.toReversed().flatMap((part) => this.#between(...part));
      return [start.at, ...line, end.at];
    };
    return { seconds: best, metres, way };
  }

  /** The corners of a section between two distances from its beginning, in this order. */
  #between(id: number, from: number, to: number): Point[] {
    const line: Point[] = [];
    const [low, high] = [Math.min(from, to), Math.max(from, to)];
    const its = this.#its[id] as number[];
    for (const p of its) {
      const [first, last] = this.#turned[p] ? [this.to, this.from] : [this.from, this.to];
      const before = this.#before[p] as number;
      if (before >= low && before <= high) line.push(this.cornerAt(first[p] as number));
      const after = before + (this.metres[p] as number);
      if (p === its.at(-1) && high >= (this.#long[id] as number) && after >= low)
        line.push(this.cornerAt(last[p] as number));
    }
    return from <= to ? line : line.reverse();
  }

  /** The trips between all spots. */
  between(spots: readonly Spot[]): Trip[][] {
    return spots.map((spot) => this.tripsFrom(spot, spots));
  }
}

/** Seconds for a way. If it is not allowed, it takes forever, even if it is no metre long. */
const needed = (pace: number | undefined, metres: number) =>
  pace === undefined || pace === Number.POSITIVE_INFINITY
    ? Number.POSITIVE_INFINITY
    : pace * metres;

/** For each corner the numbers of the things that touch it, one after the other in one list. */
function gathered(
  corners: number,
  size: number,
  endsOf: (i: number) => readonly number[],
): [Uint32Array, Uint32Array] {
  const first = new Uint32Array(corners + 1);
  for (let i = 0; i < size; i++) {
    for (const corner of endsOf(i)) first[corner + 1] = (first[corner + 1] as number) + 1;
  }
  for (let i = 0; i < corners; i++) first[i + 1] = (first[i + 1] as number) + (first[i] as number);
  const list = new Uint32Array(first[corners] as number);
  const next = first.slice();
  for (let i = 0; i < size; i++) {
    for (const corner of endsOf(i)) {
      const k = next[corner] as number;
      list[k] = i;
      next[corner] = k + 1;
    }
  }
  return [first, list];
}

export interface Trip {
  seconds: number;
  metres: number;
  /** The corners on the way, to draw it. */
  way: () => Point[];
}
export const NO_WAY: Trip = {
  seconds: Number.POSITIVE_INFINITY,
  metres: Number.POSITIVE_INFINITY,
  way: () => [],
};

/** Always gives the corner with the shortest time. */
class Heap {
  readonly #times: Float64Array;
  readonly #items: Int32Array;
  #size = 0;
  readonly #place: Int32Array;

  constructor(times: Float64Array) {
    this.#times = times;
    this.#items = new Int32Array(times.length);
    this.#place = new Int32Array(times.length).fill(-1);
  }

  /** Adds a corner, or moves it if its time got shorter. */
  put(corner: number, time: number) {
    this.#times[corner] = time;
    let i = this.#place[corner] as number;
    if (i < 0) i = this.#size++;
    while (i > 0) {
      const above = (i - 1) >> 1;
      const other = this.#items[above] as number;
      if ((this.#times[other] as number) <= time) break;
      this.#set(i, other);
      i = above;
    }
    this.#set(i, corner);
  }

  /** The next corner, or -1. */
  take(): number {
    if (!this.#size) return -1;
    const first = this.#items[0] as number;
    this.#place[first] = -1;
    this.#size -= 1;
    const size = this.#size;
    const last = this.#items[size] as number;
    if (!size) return first;
    const time = this.#times[last] as number;
    let i = 0;
    for (;;) {
      let below = 2 * i + 1;
      if (below >= size) break;
      const right = below + 1;
      if (right < size && this.#timeAt(right) < this.#timeAt(below)) below = right;
      if (this.#timeAt(below) >= time) break;
      this.#set(i, this.#items[below] as number);
      i = below;
    }
    this.#set(i, last);
    return first;
  }

  #timeAt(i: number) {
    return this.#times[this.#items[i] as number] as number;
  }

  #set(i: number, corner: number) {
    this.#items[i] = corner;
    this.#place[corner] = i;
  }
}
