import { describe, expect, it } from 'vitest';
import { messagesFrom, townFrom } from '../src/example.ts';
import {
  apart,
  diceOf,
  Finder,
  pack,
  Roads,
  readChat,
  roadsAround,
  type Spot,
  townOf,
} from '../src/index.ts';

const MIDDLE = { lat: 33.6844, lon: 73.0479 };
const town = townFrom(1, MIDDLE);
const packed = pack(town);
const roads = new Roads(packed);

/** A square of four roads. The one in the south is one-way to the east. */
const answer = {
  elements: [
    {
      type: 'way',
      id: 1,
      nodes: [1, 2],
      tags: { highway: 'residential', oneway: 'yes', name: 'South' },
    },
    { type: 'way', id: 2, nodes: [2, 3, 4, 1], tags: { highway: 'residential', name: 'Loop' } },
    { type: 'way', id: 3, nodes: [8, 9], tags: { highway: 'service' } },
    { type: 'way', id: 4, nodes: [1, 3], tags: { highway: 'footway' } },
    { type: 'way', id: 5, nodes: [4, 77], tags: { highway: 'secondary_link' } },
    { type: 'node', id: 1, lat: 33, lon: 73 },
    { type: 'node', id: 2, lat: 33, lon: 73.01 },
    { type: 'node', id: 3, lat: 33.01, lon: 73.01 },
    { type: 'node', id: 4, lat: 33.01, lon: 73 },
    { type: 'node', id: 8, lat: 33.002, lon: 73.002 },
    { type: 'node', id: 9, lat: 33.003, lon: 73.002 },
    { type: 'node', id: 10, lat: 33.005, lon: 73.005, tags: { place: 'suburb', name: 'G-9' } },
  ],
};

describe('a map', () => {
  it('asks only for roads that a motorbike can use', () => {
    const question = roadsAround(MIDDLE, 5000);
    expect(question).toContain('(around:5000,33.6844,73.0479)');
    expect(question).not.toContain('motorway');
  });

  it('is read from the answer of a map server', () => {
    const read = townOf(answer);
    expect(read.roads.map(({ kind, oneway }) => [kind, oneway])).toEqual([
      ['residential', 1],
      ['residential', 0],
      ['service', 0],
      ['secondary', 0],
    ]);
    expect(read.places).toEqual([{ name: 'G-9', at: { lat: 33.005, lon: 73.005 } }]);
    // A road whose corners are not in the answer is no road.
    expect(pack(read).kinds).toHaveLength(3);
    expect(() => townOf({ remark: 'too busy' })).toThrow();
  });

  it('drives around a one-way road, and never into a road without a way out', () => {
    const small = new Roads(pack(townOf(answer)));
    const west = small.spotAt({ lat: 33, lon: 73.002 }) as Spot;
    const east = small.spotAt({ lat: 33, lon: 73.008 }) as Spot;
    const [there] = small.tripsFrom(west, [east]);
    const [back] = small.tripsFrom(east, [west]);
    expect(there?.metres).toBeCloseTo(0.006 * 111_195 * Math.cos((33 * Math.PI) / 180), 0);
    expect(back?.metres).toBeGreaterThan(3000);
    // The service road at 73.002 is nearer, but it is an island.
    const spot = small.spotAt({ lat: 33.0025, lon: 73.0021 }) as Spot;
    expect(spot.off).toBeGreaterThan(190);
  });
});

it('gets along with a one-way road that has no length', () => {
  const node = (id: number, lat: number, lon: number) => ({ type: 'node', id, lat, lon });
  const way = (nodes: number[], oneway = 'no') => ({
    type: 'way',
    nodes,
    tags: { highway: 'residential', oneway },
  });
  // Corners 2 and 3 are at the same place, and each has another road.
  const elements = [
    node(1, 33, 73),
    node(2, 33, 73.01),
    node(3, 33, 73.01),
    node(4, 33, 73.02),
    node(5, 33.01, 73.01),
    way([1, 2]),
    way([2, 3], 'yes'),
    way([3, 4]),
    way([2, 5]),
    way([5, 3]),
  ];
  const small = new Roads(pack(townOf({ elements })));
  const [west, east] = [73.001, 73.019].map((lon) => small.spotAt({ lat: 33, lon }) as Spot);
  const [there] = small.tripsFrom(west as Spot, [east as Spot]);
  const [back] = small.tripsFrom(east as Spot, [west as Spot]);
  expect(there?.metres).toBeCloseTo(0.018 * 111_195 * Math.cos((33 * Math.PI) / 180), -1);
  expect(back?.metres).toBeGreaterThan((there?.metres ?? 0) + 2000);
});

describe('ways through a town', () => {
  const dice = diceOf(5);
  const anywhere = () => ({
    lat: MIDDLE.lat + (dice() - 0.5) * 0.035,
    lon: MIDDLE.lon + (dice() - 0.5) * 0.04,
  });
  const spots = Array.from({ length: 25 }, () => roads.spotAt(anywhere()) as Spot);
  const trips = roads.between(spots);

  it('snaps to the nearest road', () => {
    for (let k = 0; k < 40; k++) {
      const point = anywhere();
      const found = roads.spotAt(point) as Spot;
      let nearest = Number.POSITIVE_INFINITY;
      for (let piece = 0; piece < roads.from.length; piece++) {
        const [a, b] = [
          roads.cornerAt(roads.from[piece] as number),
          roads.cornerAt(roads.to[piece] as number),
        ];
        for (let s = 0; s <= 20; s++) {
          const share = s / 20;
          nearest = Math.min(
            nearest,
            apart(point, {
              lat: a.lat + share * (b.lat - a.lat),
              lon: a.lon + share * (b.lon - a.lon),
            }),
          );
        }
      }
      // Dead ends that cannot be left again do not count, so it may be a little farther.
      expect(found.off).toBeGreaterThan(nearest - 3);
      expect(found.off).toBeLessThan(nearest + 60);
    }
  });

  it('finds a way between all places, as long as it says', () => {
    trips.forEach((row, i) => {
      row.forEach(({ metres, seconds, way }, j) => {
        expect(seconds).toBeLessThan(3600);
        const line = way();
        const drawn = line
          .slice(1)
          .reduce((sum, at, k) => sum + apart(line[k] as typeof at, at), 0);
        expect(Math.abs(drawn - metres)).toBeLessThan(2);
        expect(metres).toBeGreaterThanOrEqual(
          apart((spots[i] as Spot).at, (spots[j] as Spot).at) - 2,
        );
        expect(way()).toEqual(line);
      });
    });
  });

  it('never finds a shorter way over a third place', () => {
    for (let a = 0; a < 25; a++) {
      for (let b = 0; b < 25; b++) {
        for (let c = 0; c < 25; c++) {
          const direct = trips[a]?.[b]?.seconds as number;
          const over = (trips[a]?.[c]?.seconds as number) + (trips[c]?.[b]?.seconds as number);
          expect(direct).toBeLessThanOrEqual(over + 0.01);
        }
      }
    }
  });
});

describe('a search without internet', () => {
  const finder = new Finder(packed);
  it('finds a street in the part of the town that is named', () => {
    const [hit] = finder.find('House 5, St. 12, C-3', MIDDLE);
    expect(hit?.name).toBe('Street 12, near C-3');
    const area = town.places.find(({ name }) => name === 'C-3') as (typeof town.places)[number];
    expect(apart(hit?.at as typeof MIDDLE, area.at)).toBeLessThan(600);
  });

  it('finds an area, and a name that is only begun', () => {
    expect(finder.find('b 4', MIDDLE)[0]?.name).toBe('B-4');
    expect(finder.find('Mark', MIDDLE)[0]?.name).toMatch(/^Market Road, near /);
    expect(finder.find('nowhere at all', MIDDLE)).toEqual([]);
  });

  it('says where each street is, if many have the same name', () => {
    const hits = finder.find('Street 5', MIDDLE);
    expect(hits).toHaveLength(4);
    expect(new Set(hits.map(({ name }) => name)).size).toBe(4);
  });

  it('gives an example that can be read again', () => {
    const found = readChat(messagesFrom(3, town, 30), MIDDLE);
    expect(found).toHaveLength(30);
    expect(found.filter(({ at, phone, text }) => !at || !phone || !text)).toEqual([]);
    expect(found.filter(({ cash }) => cash > 0).length).toBeGreaterThan(12);
  });
});
