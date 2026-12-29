import { apart, type Point } from './geo.ts';
import type { Packed } from './graph.ts';

export interface Hit {
  name: string;
  at: Point;
}

/** "G-9/1", "g 9/1" and "G9/1" are the same. */
const plain = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\bst(?:reet)?\.?\s*(?:no\.?|number|#)?\s*(?=\d)/g, 'street ')
    .replace(/\brd\b\.?/g, 'road')
    .replace(/\b([a-z])[\s-]+(?=\d)/g, '$1')
    .replace(/[^\p{L}\p{N}/]+/gu, ' ')
    .trim();

/** Does the longer text have all of the shorter one, as whole words? */
const holds = (text: string, part: string) => part !== '' && ` ${text} `.includes(` ${part} `);

/** Says nothing about where it is. */
const EMPTY = /^(?:street|road|lane|avenue|service road|gali)$/;

/**
 * Looks for "House 5, Street 12, G-9/1" in the names of the map, without the internet. A street
 * with a common name is looked for near the part of the town that is named, too.
 */
export class Finder {
  readonly #places: { plain: string; name: string; at: Point }[];
  readonly #streets = new Map<string, { name: string; at: Point[] }>();

  constructor({ places, names, named, starts, line, corners }: Packed) {
    this.#places = places
      .map(({ name, at }) => ({ plain: plain(name), name, at }))
      .sort((a, b) => b.plain.length - a.plain.length);
    named.forEach((number, road) => {
      const name = names[number] as string;
      if (!name) return;
      const key = plain(name);
      if (EMPTY.test(key)) return;
      const middle = ((starts[road] as number) + (starts[road + 1] as number)) >> 1;
      const corner = line[middle] as number;
      const at = { lat: corners[corner * 2] as number, lon: corners[corner * 2 + 1] as number };
      const known = this.#streets.get(key);
      if (known) known.at.push(at);
      else this.#streets.set(key, { name, at: [at] });
    });
  }

  find(text: string, near: Point, most = 6): Hit[] {
    const wanted = plain(text);
    if (wanted.length < 2) return [];
    // If the map does not know F-7/2, then F-7 is better than nothing.
    const wide = wanted.replace(/(?<=\p{L}\d+)\/\d+/gu, '');
    const areas = [wanted, wide].flatMap((one) => this.#places.filter((p) => holds(one, p.plain)));
    const middle = areas[0]?.at;
    const hits: (Hit & { rank: number })[] = [];
    for (const [key, { name, at }] of this.#streets) {
      const exact = holds(wanted, key);
      if (!exact && !key.startsWith(wanted)) continue;
      const from = middle ?? near;
      const sorted = [...at].sort((a, b) => apart(a, from) - apart(b, from));
      // Many streets have the same name. Without an area, each of them could be meant.
      const chosen: Point[] = [];
      for (const one of sorted) {
        if (chosen.length >= (middle ? 1 : 4)) break;
        if (chosen.every((other) => apart(one, other) > 700)) chosen.push(one);
      }
      for (const one of chosen) {
        // Longer names say more. What is far from the named area is probably wrong.
        const rank = apart(one, from) / 1000 - (exact ? 3 + key.length / 5 : 0);
        hits.push({ name: `${name}, near ${this.#areaOf(one)}`, at: one, rank });
      }
    }
    for (const place of new Set(areas)) {
      hits.push({ name: place.name, at: place.at, rank: 1.5 - place.plain.length / 100 });
    }
    for (const { name, at, plain: key } of this.#places) {
      if (!holds(wanted, key) && key.startsWith(wanted))
        hits.push({ name, at, rank: 2 + apart(at, near) / 1000 });
    }
    hits.sort((a, b) => a.rank - b.rank);
    return hits.slice(0, most).map(({ name, at }) => ({ name, at }));
  }

  /** The part of the town that is nearest to a place. */
  #areaOf(at: Point): string {
    let [best, least] = ['', Number.POSITIVE_INFINITY];
    for (const place of this.#places) {
      const metres = apart(place.at, at);
      if (metres < least) [best, least] = [place.name, metres];
    }
    return best;
  }
}
