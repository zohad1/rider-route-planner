import { readFileSync } from 'node:fs';
import { messagesFrom, townFrom } from '../packages/route/src/example.ts';
import {
  diceOf,
  type Point,
  pack,
  Roads,
  readChat,
  Search,
  type Spot,
  type Town,
  townOf,
} from '../packages/route/src/index.ts';

/**
 * Plans days of deliveries and compares the ways to order them. Without a file, the towns do not
 * exist. With a saved answer of a map server, they are at random corners of its roads:
 * `node lab/measure.ts islamabad.json`
 */
const [, , file] = process.argv;
const MIDDLE = { lat: 33.6844, lon: 73.0479 };
const DAYS = 10;
const median = (all: number[]) => [...all].sort((a, b) => a - b)[all.length >> 1] as number;
const km = (metres: number) => `${(metres / 1000).toFixed(1)} km`;
const share = (one: number) => `${Math.round(one * 100)}%`;
const range = (all: number[]) =>
  `${share(median(all))} (${share(Math.min(...all))} to ${share(Math.max(...all))})`;

type Day = { roads: Roads; places: Point[] };

function madeUp(seed: number, count: number): Day {
  const town = townFrom(seed, MIDDLE, 9);
  const stops = readChat(messagesFrom(seed, town, count), MIDDLE);
  return { roads: new Roads(pack(town)), places: [MIDDLE, ...stops.map(({ at }) => at ?? MIDDLE)] };
}

function onRealRoads(town: Town, roads: Roads, seed: number, count: number): Day {
  const dice = diceOf(seed);
  const corners = town.roads
    .filter(({ kind }) => kind === 'residential')
    .flatMap(({ nodes }) => town.corners.get(nodes[0] as number) ?? []);
  const places = Array.from(
    { length: count + 1 },
    () => corners[Math.floor(dice() * corners.length)] as Point,
  );
  return { roads, places };
}

function measured({ roads, places }: Day, seed: number) {
  const spots = places.map((at) => roads.spotAt(at) as Spot);
  let clock = performance.now();
  const trips = roads.between(spots);
  const ways = performance.now() - clock;
  const times = trips.map((row) => row.map(({ seconds }) => seconds));
  const none = spots.map(() => null);
  const search = new Search(
    { times, stay: spots.map(() => 0), until: none, start: 0, end: 0 },
    seed,
  );
  clock = performance.now();
  search.run(300);
  const order = performance.now() - clock;
  const sum = (stops: number[], what: 'metres' | 'seconds') => {
    const all = [0, ...stops, 0];
    return all
      .slice(1)
      .reduce((now, to, k) => now + (trips[all[k] as number]?.[to]?.[what] ?? 0), 0);
  };
  const left = new Set(places.map((_, k) => k).slice(1));
  const greedy: number[] = [];
  for (let last = 0; left.size; last = greedy.at(-1) as number) {
    const next = [...left].reduce((a, b) =>
      (times[last]?.[b] as number) < (times[last]?.[a] as number) ? b : a,
    );
    left.delete(next);
    greedy.push(next);
  }
  const best = search.plan.order;
  return {
    came: sum([...places.keys()].slice(1), 'metres'),
    nearest: sum(greedy, 'metres'),
    best: sum(best, 'metres'),
    metres: 1 - sum(best, 'metres') / sum(greedy, 'metres'),
    seconds: 1 - sum(best, 'seconds') / sum(greedy, 'seconds'),
    ways,
    order,
  };
}

const real = file ? townOf(JSON.parse(readFileSync(file, 'utf8'))) : null;
const realRoads = real && new Roads(pack(real));
console.log(
  '| Stops | As they came in | Always to the nearest | This program | Less road | Less time | Time for all ways | Time for the order |',
);
console.log('| --- | --- | --- | --- | --- | --- | --- | --- |');
for (const count of [15, 30, 45, 60]) {
  const rows = Array.from({ length: DAYS }, (_, i) => {
    const seed = i + 1;
    const day = real && realRoads ? onRealRoads(real, realRoads, seed, count) : madeUp(seed, count);
    return measured(day, seed);
  });
  const all = (key: keyof (typeof rows)[number]) => rows.map((row) => row[key]);
  console.log(
    `| ${count} | ${km(median(all('came')))} | ${km(median(all('nearest')))} | ${km(median(all('best')))} | ${range(all('metres'))} | ${range(all('seconds'))} | ${Math.round(median(all('ways')))} ms | ${Math.round(median(all('order')))} ms |`,
  );
}
