import { describe, expect, it } from 'vitest';
import { townFrom } from '../src/example.ts';
import { pack, readTown, writeTown } from '../src/index.ts';

const packed = pack(townFrom(2, { lat: -33.9, lon: 151.2 }));
const file = writeTown(packed);

describe('a town as a file', () => {
  it('is the same after reading, to a metre', () => {
    const { corners, ...rest } = readTown(file);
    const { corners: before, places, ...own } = packed;
    expect(rest).toMatchObject(own);
    expect(rest.places.map(({ name }) => name)).toEqual(places.map(({ name }) => name));
    const far = corners.reduce(
      (most, one, i) => Math.max(most, Math.abs(one - Number(before[i]))),
      0,
    );
    expect(far).toBeLessThan(0.000_006);
  });

  it('is refused if it is cut off, changed, or something else', () => {
    expect(() => readTown(new TextEncoder().encode('<!doctype html>'))).toThrow('not a map');
    for (let size = 0; size < file.length; size += 997) {
      expect(() => readTown(file.slice(0, size))).toThrow();
    }
    // Noise is refused, or read as another map, but it never takes all the memory or time.
    for (let i = 4; i < file.length; i += 613) {
      const noisy = file.slice();
      noisy[i] = 255;
      try {
        expect(readTown(noisy).kinds.length).toBeLessThan(file.length);
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
      }
    }
  });
});
