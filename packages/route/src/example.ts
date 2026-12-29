import { DEGREE, type Point, shrink } from './geo.ts';
import { diceOf } from './order.ts';
import type { Kind, Road, Town } from './roads.ts';

const NAMES = ['Market', 'Canal', 'College', 'Garden', 'Mill', 'Station', 'Hill', 'Park'];

/**
 * Draws a town that does not exist: wide roads every 800 metres, sectors with crooked streets
 * between them, some one-way roads, dead ends, and a river with few bridges.
 */
export function townFrom(seed: number, middle: Point, sectors = 5): Town {
  const dice = diceOf(seed);
  const town: Town = { roads: [], corners: new Map(), places: [] };
  const [block, side] = [100, 8 * sectors];
  const half = (side * block) / 2;
  const id = (x: number, y: number) => y * 1000 + x + 1;
  const shake = (size: number) => (dice() - 0.5) * size;
  for (let y = 0; y <= side; y++) {
    for (let x = 0; x <= side; x++) {
      const wide = x % 8 === 0 || y % 8 === 0;
      const [e, n] = [
        x * block - half + shake(wide ? 10 : 45),
        y * block - half + shake(wide ? 10 : 45),
      ];
      town.corners.set(id(x, y), {
        lat: middle.lat + n / DEGREE,
        lon: middle.lon + e / DEGREE / shrink(middle.lat),
      });
    }
  }
  // The river flows from west to east through the middle of a row of blocks.
  const river = Math.floor(side / 2) + 3;
  const crosses = (y: number) => y === river;
  const add = (name: string, kind: Kind, nodes: number[], oneway: Road['oneway'] = 0) => {
    if (nodes.length > 1) town.roads.push({ name, kind, nodes, oneway });
  };
  for (let k = 0; k <= side; k++) {
    const line = Array.from({ length: side + 1 }, (_, i) => i);
    if (k % 8 === 0) {
      const name = `${NAMES[(k / 8) % NAMES.length]} Road`;
      const kind = k === side / 2 || k % 16 === 0 ? 'primary' : 'secondary';
      const across = line.map((x) => id(x, k));
      add(name, kind, across);
      // Only every second wide road has a bridge.
      const up = line.map((y) => id(k, y));
      const avenue = `${k / 8 + 1}. Avenue`;
      if (k % 16 === 0) add(avenue, kind, up);
      else {
        add(avenue, kind, up.slice(0, river + 1));
        add(avenue, kind, up.slice(river + 1));
      }
    }
  }
  for (let sy = 0; sy < sectors; sy++) {
    for (let sx = 0; sx < sectors; sx++) {
      const name = `${String.fromCharCode(65 + sy)}-${sx + 1}`;
      const spot = (x: number, y: number) => id(sx * 8 + x, sy * 8 + y);
      town.places.push({ name, at: town.corners.get(spot(4, 4)) as Point });
      let number = 1;
      for (let k = 1; k < 8; k++) {
        for (const flat of [true, false]) {
          const line = Array.from({ length: 9 }, (_, i) => (flat ? spot(i, k) : spot(k, i)));
          const gap = 1 + Math.floor(dice() * 7);
          const oneway = dice() < 0.12 ? (dice() < 0.5 ? 1 : -1) : 0;
          const street = `Street ${number++}`;
          const cut = flat ? -1 : river - sy * 8;
          const parts: number[][] = [];
          // A gap makes dead ends, and nobody crosses the river on a small street.
          if (dice() < 0.35) parts.push(line.slice(0, gap + 1), line.slice(gap + 1));
          else parts.push(line);
          for (const part of parts) {
            const wet = part.findIndex((one) => crosses(Math.floor((one - 1) / 1000)));
            const kind = k === 4 ? 'tertiary' : 'residential';
            if (cut >= 0 && cut < 8 && wet >= 0) {
              add(street, kind, part.slice(0, wet + 1), 0);
              add(street, kind, part.slice(wet + 1), 0);
            } else add(street, kind, part, k === 4 ? 0 : oneway);
          }
        }
      }
    }
  }
  return town;
}

const PEOPLE = [
  'Ayesha',
  'Bilal',
  'Carla',
  'Danish',
  'Emma',
  'Farhan',
  'George',
  'Hina',
  'Imran',
  'Julia',
];

/** Messages as customers write them, for places in such a town. */
export function messagesFrom(seed: number, town: Town, count: number): string {
  const dice = diceOf(seed);
  const streets = town.roads.filter(({ kind }) => kind === 'residential');
  return Array.from({ length: count }, (_, i) => {
    const { nodes } = streets[Math.floor(dice() * streets.length)] as Road;
    const k = Math.floor(dice() * (nodes.length - 1));
    const [a, b] = [nodes[k], nodes[k + 1]].map((one) => town.corners.get(one as number) as Point);
    const share = dice();
    const [lat, lon] = (['lat', 'lon'] as const).map((axis) =>
      (
        (a as Point)[axis] +
        share * ((b as Point)[axis] - (a as Point)[axis]) +
        shake(dice)
      ).toFixed(6),
    );
    const phone = `0300-${String(1_000_000 + Math.floor(dice() * 8_999_999))}`;
    const cash = dice() < 0.7 ? `, Rs ${(5 + Math.floor(dice() * 60)) * 100}` : '';
    const until = dice() < 0.12 ? `, before ${1 + Math.floor(dice() * 4)}pm` : '';
    return `${PEOPLE[i % PEOPLE.length]} ${Math.floor(i / PEOPLE.length) + 1}, ${phone}${cash}${until}\nhttps://maps.google.com/?q=${lat},${lon}`;
  }).join('\n\n');
}
/** Doors are a few metres from the middle of the road. */
const shake = (dice: () => number) => (dice() - 0.5) * 0.0003;
