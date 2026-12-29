import type { Point } from './geo.ts';

/**
 * Plus Codes are short addresses for every place on earth, such as "M3V6+2X Islamabad". Google Maps
 * shows them for places without a street address. The rules are open:
 * https://github.com/google/open-location-code
 */
const SIGNS = '23456789CFGHJMPQRVWX';
const FULL = 8;

export const PLUS_CODE = /\b([23456789CFGHJMPQRVWX]{2,8}\+[23456789CFGHJMPQRVWX]{2,7})(?![\w+])/i;

/** The middle of a full code. */
function middleOf(code: string): Point | null {
  const digits = code.replace('+', '').toUpperCase();
  let [lat, lon, high, wide] = [-90, -180, 400, 400];
  let [i, pairs] = [0, 0];
  for (; i + 1 < digits.length && pairs < 5; i += 2, pairs++) {
    [high, wide] = [high / 20, wide / 20];
    lat += SIGNS.indexOf(digits[i] as string) * high;
    lon += SIGNS.indexOf(digits[i + 1] as string) * wide;
  }
  // Each further sign cuts the square into five rows of four.
  for (; i < digits.length; i++) {
    const value = SIGNS.indexOf(digits[i] as string);
    [high, wide] = [high / 5, wide / 4];
    lat += Math.floor(value / 4) * high;
    lon += (value % 4) * wide;
  }
  const at = { lat: lat + high / 2, lon: lon + wide / 2 };
  return at.lat < 90 && at.lon < 180 ? at : null;
}

/** The first signs of the code of a place. */
function startOf({ lat, lon }: Point, length: number): string {
  let [y, x, size] = [lat + 90, lon + 180, 20];
  let code = '';
  while (code.length < length) {
    code += SIGNS[Math.floor(y / size)] as string;
    code += SIGNS[Math.floor(x / size)] as string;
    [y, x, size] = [y % size, x % size, size / 20];
  }
  return code.slice(0, length);
}

/** Reads a code. A short one means the nearest place with this ending. */
export function readPlusCode(code: string, near: Point | null): Point | null {
  const missing = FULL - code.indexOf('+');
  if (missing <= 0) return middleOf(code);
  if (missing % 2 || !near) return null;
  const found = middleOf(startOf(near, missing) + code);
  if (!found) return null;
  // The nearest one can be on the other side of a line of the grid.
  const size = 400 / 20 ** (missing / 2);
  for (const axis of ['lat', 'lon'] as const) {
    if (found[axis] - near[axis] > size / 2) found[axis] -= size;
    else if (near[axis] - found[axis] > size / 2) found[axis] += size;
  }
  return found;
}
