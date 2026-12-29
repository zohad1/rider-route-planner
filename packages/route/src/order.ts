export interface Task {
  /** Seconds between two stops. `times[a][b]` is from a to b. */
  times: readonly (readonly number[])[];
  /** Seconds at each stop, and the latest second for being there, if there is one. */
  stay: readonly number[];
  until: readonly (number | null)[];
  /** The number of the stop where the way begins, and where it has to end, or null for anywhere. */
  start: number;
  end: number | null;
}

export interface Plan {
  /** Numbers of the stops, without the start and the end. */
  order: number[];
  /** Seconds after the beginning, when each of them is reached. */
  reached: number[];
  /** Seconds for all, and how many come too late. */
  seconds: number;
  late: number;
}

/** Being a minute late costs as much as such a number of minutes on the road. */
const LATE = 20;
/** Seconds that stand for "there is no way". */
const NO_WAY = 1e6;

/** Numbers that look random, and are the same each time. */
export function diceOf(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4_294_967_296;
  };
}

/** Finds a short way through all stops by changing it a little, again and again. */
export class Search {
  readonly #task: Task;
  readonly #dice: () => number;
  readonly #timed: boolean;
  #best: number[];
  #cost: number;

  constructor(task: Task, seed = 1, order?: readonly number[]) {
    const times = task.times.map((row) => row.map((time) => Math.min(time, NO_WAY)));
    this.#task = { ...task, times };
    this.#dice = diceOf(seed);
    const { start, end } = task;
    const stops = times.map((_, i) => i).filter((i) => i !== start && i !== end);
    this.#timed = stops.some((i) => task.until[i] !== null);
    this.#best = this.#improve(order ? [...order] : this.#nearest(stops));
    this.#cost = this.#costOf(this.#best);
  }

  get plan(): Plan {
    const { times, stay, until, start, end } = this.#task;
    let [now, last, late] = [0, start, 0];
    const reached: number[] = [];
    for (const stop of this.#best) {
      now += this.#between(last, stop);
      reached.push(now);
      if (now > (until[stop] ?? Number.POSITIVE_INFINITY)) late += 1;
      now += stay[stop] as number;
      last = stop;
    }
    if (end !== null) now += (times[last] as number[])[end] as number;
    return { order: [...this.#best], reached, seconds: now, late };
  }

  /** Tries for so many rounds. */
  run(rounds: number) {
    if (this.#best.length < 3) return;
    for (let round = 0; round < rounds; round++) {
      const next = this.#improve(this.#shaken(this.#best));
      const cost = this.#costOf(next);
      if (cost < this.#cost - 1e-6) [this.#best, this.#cost] = [next, cost];
    }
  }

  #between(a: number, b: number): number {
    return (this.#task.times[a] as number[])[b] as number;
  }

  #nearest(stops: number[]): number[] {
    const left = new Set(stops);
    const order: number[] = [];
    let last = this.#task.start;
    while (left.size) {
      let next = -1;
      for (const stop of left) {
        if (next < 0 || this.#between(last, stop) < this.#between(last, next)) next = stop;
      }
      left.delete(next);
      order.push(next);
      last = next;
    }
    return order;
  }

  /** Cuts the way into pieces, and puts them together in another order. */
  #shaken(order: readonly number[]): number[] {
    const n = order.length;
    // Only a part of the way changes, so that the rest stays as good as it is.
    const span = Math.min(n, 5 + Math.floor(this.#dice() * 25));
    const from = Math.floor(this.#dice() * (n - span + 1));
    const cuts = [0, 1, 2].map(() => from + Math.floor(this.#dice() * (span + 1)));
    const [a, b, c] = cuts.sort((x, y) => x - y) as [number, number, number];
    return [...order.slice(0, a), ...order.slice(b, c), ...order.slice(a, b), ...order.slice(c)];
  }

  #costOf(order: readonly number[]): number {
    const { stay, until, start, end } = this.#task;
    let [now, last, late] = [0, start, 0];
    for (const stop of order) {
      now += this.#between(last, stop);
      const limit = until[stop];
      if (limit != null && now > limit) late += now - limit;
      now += stay[stop] as number;
      last = stop;
    }
    if (end !== null) now += this.#between(last, end);
    return now + late * LATE;
  }

  #improve(order: number[]): number[] {
    let now = order;
    for (;;) {
      const next = this.#timed ? this.#stepTimed(now) : this.#step(now);
      if (!next) return now;
      now = next;
    }
  }

  /** Moves one to three stops, or turns a part around. Null if nothing of this helps. */
  #step(order: readonly number[]): number[] | null {
    const { start, end } = this.#task;
    const n = order.length;
    // Seconds on the way up to each stop, in this direction and in the other one.
    const [ahead, back] = [new Float64Array(n), new Float64Array(n)];
    for (let i = 1; i < n; i++) {
      const [a, b] = [order[i - 1] as number, order[i] as number];
      ahead[i] = (ahead[i - 1] as number) + this.#between(a, b);
      back[i] = (back[i - 1] as number) + this.#between(b, a);
    }
    const at = (i: number) => (i < 0 ? start : i < n ? (order[i] as number) : end);
    // The way ends at the last stop if no end is given. So nothing is added there.
    const join = (a: number | null, b: number | null) =>
      a === null || b === null ? 0 : this.#between(a, b);
    let [best, i1, j1, k1, turn] = [-1e-6, 0, 0, 0, false];
    for (let i = 0; i < n; i++) {
      for (let j = i; j < n; j++) {
        const [first, last] = [at(i), at(j)];
        const turned = (back[j] as number) - (back[i] as number);
        const straight = (ahead[j] as number) - (ahead[i] as number);
        const cut = join(at(i - 1), first) + join(last, at(j + 1));
        const here = join(at(i - 1), last) + turned + join(first, at(j + 1)) - straight - cut;
        if (here < best) [best, i1, j1, k1, turn] = [here, i, j, i, true];
        if (j - i > 2) continue;
        const gain = join(at(i - 1), at(j + 1)) - cut;
        for (let k = -1; k < n; k++) {
          // Between k and k + 1.
          if (k >= i - 1 && k <= j) continue;
          const [x, y] = [at(k), at(k + 1)];
          const open = gain - join(x, y);
          const same = open + join(x, first) + join(last, y);
          if (same < best) [best, i1, j1, k1, turn] = [same, i, j, k + 1, false];
          const other = open + join(x, last) + join(first, y) + turned - straight;
          if (other < best) [best, i1, j1, k1, turn] = [other, i, j, k + 1, true];
        }
      }
    }
    return best < -1e-6 ? changed(order, i1, j1, k1, turn) : null;
  }

  /** The same with times that have to be kept. Then the whole way has to be looked at. */
  #stepTimed(order: readonly number[]): number[] | null {
    const n = order.length;
    const cost = this.#costOf(order) - 1e-6;
    const from = Math.floor(this.#dice() * n);
    for (let s = 0; s < n; s++) {
      const i = (from + s) % n;
      for (let j = i; j < n; j++) {
        const turned = changed(order, i, j, i, true);
        if (this.#costOf(turned) < cost) return turned;
        if (j - i > 2) continue;
        for (let k = 0; k <= n; k++) {
          if (k >= i && k <= j + 1) continue;
          for (const turn of [false, true]) {
            const next = changed(order, i, j, k, turn);
            if (this.#costOf(next) < cost) return next;
          }
        }
      }
    }
    return null;
  }
}

/** Takes the stops i to j out, and puts them in front of the one that was at k. */
function changed(order: readonly number[], i: number, j: number, k: number, turn: boolean) {
  const part = order.slice(i, j + 1);
  if (turn) part.reverse();
  if (k < i) return [...order.slice(0, k), ...part, ...order.slice(k, i), ...order.slice(j + 1)];
  if (k > j) {
    return [...order.slice(0, i), ...order.slice(j + 1, k), ...part, ...order.slice(k)];
  }
  return [...order.slice(0, i), ...part, ...order.slice(j + 1)];
}
