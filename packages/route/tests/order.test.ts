import { describe, expect, it } from 'vitest';
import { diceOf, Search, type Task } from '../src/index.ts';

/** Places on a plane, with a wind that makes one direction slower. */
function taskOf(seed: number, stops: number, end: boolean, limits = 0): Task {
  const dice = diceOf(seed);
  const at = Array.from({ length: stops + 1 }, () => [dice() * 1000, dice() * 1000] as const);
  const times = at.map(([x, y]) =>
    at.map(([u, v]) => Math.hypot(x - u, y - v) + 0.2 * Math.max(0, u - x)),
  );
  const until = at.map((_, i) => (i > 0 && i <= limits ? 700 + dice() * 1800 : null));
  return { times, stay: at.map((_, i) => (i ? 60 : 0)), until, start: 0, end: end ? 0 : null };
}

/** The shortest way of all, by looking at each set of stops. */
function shortest({ times, start, end }: Task): number {
  const n = times.length - 1;
  const best = Array.from({ length: 1 << n }, () =>
    new Float64Array(n).fill(Number.POSITIVE_INFINITY),
  );
  const time = (a: number, b: number) => (times[a] as number[])[b] as number;
  for (let i = 0; i < n; i++) (best[1 << i] as Float64Array)[i] = time(start, i + 1);
  for (let set = 1; set < 1 << n; set++) {
    for (let last = 0; last < n; last++) {
      const now = (best[set] as Float64Array)[last] as number;
      if (now === Number.POSITIVE_INFINITY) continue;
      for (let next = 0; next < n; next++) {
        if (set & (1 << next)) continue;
        const row = best[set | (1 << next)] as Float64Array;
        row[next] = Math.min(row[next] as number, now + time(last + 1, next + 1));
      }
    }
  }
  const ends = [...(best[(1 << n) - 1] as Float64Array)];
  return Math.min(...ends.map((one, i) => one + (end === null ? 0 : time(i + 1, end))));
}

const all = (n: number): number[][] =>
  n === 0
    ? [[]]
    : all(n - 1).flatMap((one) => Array.from({ length: n }, (_, i) => one.toSpliced(i, 0, n)));

describe('the best order', () => {
  it('is as short as the shortest of all orders', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const task = taskOf(seed, 11, seed % 2 === 0);
      const search = new Search(task, seed);
      search.run(150);
      const { seconds, order } = search.plan;
      expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: 11 }, (_, i) => i + 1));
      expect(seconds - 11 * 60).toBeCloseTo(shortest(task), 5);
    }
  });

  it('keeps promised times, if any order can', () => {
    let possible = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const task = taskOf(seed, 6, false, 3);
      const plans = all(6).map((order) => {
        let [now, last, late] = [0, 0, 0];
        for (const stop of order) {
          now += (task.times[last] as number[])[stop] as number;
          if (now > (task.until[stop] ?? Number.POSITIVE_INFINITY)) late += 1;
          now += 60;
          last = stop;
        }
        return { now, late };
      });
      const onTime = plans.filter(({ late }) => late === 0);
      const search = new Search(task, seed);
      search.run(100);
      if (!onTime.length) continue;
      possible += 1;
      expect(search.plan.late).toBe(0);
      expect(search.plan.seconds).toBeCloseTo(Math.min(...onTime.map(({ now }) => now)), 5);
    }
    expect(possible).toBeGreaterThan(6);
  });

  it('works for no stop, one stop, and a place without a way', () => {
    const none = { times: [[0]], stay: [0], until: [null], start: 0, end: null };
    expect(new Search(none).plan).toEqual({ order: [], reached: [], seconds: 0, late: 0 });
    const far = Number.POSITIVE_INFINITY;
    const times = [
      [0, far, 5, 9],
      [far, 0, far, far],
      [5, far, 0, 4],
      [9, far, 4, 0],
    ];
    const search = new Search({
      times,
      stay: [0, 0, 0, 0],
      until: [null, null, null, null],
      start: 0,
      end: null,
    });
    search.run(20);
    expect(search.plan.order).toEqual([2, 3, 1]);
  });
});
