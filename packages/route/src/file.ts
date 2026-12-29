import type { Packed } from './graph.ts';

/** A town as a file. Numbers are written as steps from the one before, which are small. */
const MARK = 0x52_4f_41_31; // "ROA1"
/** Parts of a degree: about a metre. */
const FINE = 1e5;

class Writer {
  #bytes = new Uint8Array(1 << 16);
  #size = 0;

  byte(value: number) {
    if (this.#size === this.#bytes.length) {
      const more = new Uint8Array(this.#size * 2);
      more.set(this.#bytes);
      this.#bytes = more;
    }
    this.#bytes[this.#size++] = value;
  }
  /** Seven bits in each byte. The highest bit says that more follow. */
  count(value: number) {
    let rest = value;
    while (rest > 127) {
      this.byte((rest % 128) | 128);
      rest = Math.floor(rest / 128);
    }
    this.byte(rest);
  }
  /** Also below zero: 0, -1, 1, -2, 2 and so on. */
  step(value: number) {
    this.count(value < 0 ? -value * 2 - 1 : value * 2);
  }
  text(value: string) {
    const bytes = new TextEncoder().encode(value);
    this.count(bytes.length);
    for (const one of bytes) this.byte(one);
  }
  get bytes() {
    return this.#bytes.slice(0, this.#size);
  }
}

class Reader {
  readonly #bytes: Uint8Array;
  #at = 0;

  constructor(bytes: Uint8Array) {
    this.#bytes = bytes;
  }
  byte(): number {
    const value = this.#bytes[this.#at++];
    if (value === undefined) throw new Error('This map is not complete.');
    return value;
  }
  count(): number {
    let [value, size] = [0, 1];
    for (;;) {
      const one = this.byte();
      value += (one & 127) * size;
      if (one < 128) return value;
      size *= 128;
    }
  }
  step(): number {
    const value = this.count();
    return value % 2 ? -(value + 1) / 2 : value / 2;
  }
  /** A number of things that follow. Each has at least one byte, so there cannot be more. */
  size(): number {
    const value = this.count();
    if (value > this.#bytes.length - this.#at) throw new Error('This map is broken.');
    return value;
  }
  text(): string {
    const size = this.size();
    this.#at += size;
    return new TextDecoder().decode(this.#bytes.subarray(this.#at - size, this.#at));
  }
}

export function writeTown({ corners, starts, line, kinds, oneway, named, names, places }: Packed) {
  const out = new Writer();
  for (const shift of [24, 16, 8, 0]) out.byte((MARK >>> shift) & 255);
  out.count(corners.length / 2);
  let [lat, lon] = [0, 0];
  for (let i = 0; i < corners.length; i += 2) {
    const [y, x] = [corners[i], corners[i + 1]].map((one) => Math.round((one as number) * FINE));
    out.step((y as number) - lat);
    out.step((x as number) - lon);
    [lat, lon] = [y as number, x as number];
  }
  out.count(kinds.length);
  let last = 0;
  for (let r = 0; r < kinds.length; r++) {
    out.byte((kinds[r] as number) * 4 + (oneway[r] as number) + 1);
    out.count(named[r] as number);
    const [from, to] = [starts[r] as number, starts[r + 1] as number];
    out.count(to - from);
    for (let k = from; k < to; k++) {
      out.step((line[k] as number) - last);
      last = line[k] as number;
    }
  }
  out.count(names.length);
  for (const name of names) out.text(name);
  out.count(places.length);
  for (const { name, at } of places) {
    out.text(name);
    out.step(Math.round(at.lat * FINE));
    out.step(Math.round(at.lon * FINE));
  }
  return out.bytes;
}

/** Reads the file again. A file that is broken is refused, and never half read. */
export function readTown(bytes: Uint8Array): Packed {
  const from = new Reader(bytes);
  let mark = 0;
  for (let i = 0; i < 4; i++) mark = mark * 256 + from.byte();
  if (mark !== MARK) throw new Error('This is not a map of this program.');
  const count = from.size();
  const corners = new Float64Array(count * 2);
  let [lat, lon] = [0, 0];
  for (let i = 0; i < count; i++) {
    lat += from.step();
    lon += from.step();
    corners[i * 2] = lat / FINE;
    corners[i * 2 + 1] = lon / FINE;
  }
  const size = from.size();
  const [kinds, oneway] = [new Uint8Array(size), new Int8Array(size)];
  const [named, starts] = [new Uint32Array(size), new Uint32Array(size + 1)];
  const line: number[] = [];
  let last = 0;
  for (let r = 0; r < size; r++) {
    const one = from.byte();
    kinds[r] = one >> 2;
    oneway[r] = (one & 3) - 1;
    named[r] = from.count();
    for (let left = from.size(); left > 0; left--) {
      last += from.step();
      if (last < 0 || last >= count) throw new Error('This map is broken.');
      line.push(last);
    }
    starts[r + 1] = line.length;
  }
  const names = Array.from({ length: from.size() }, () => from.text());
  const places = Array.from({ length: from.size() }, () => ({
    name: from.text(),
    at: { lat: from.step() / FINE, lon: from.step() / FINE },
  }));
  if (named.some((one) => one >= names.length)) throw new Error('This map is broken.');
  return { corners, starts, line: Uint32Array.from(line), kinds, oneway, named, names, places };
}
