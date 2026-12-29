import { DEGREE, KINDS, type Kind, type Packed, type Point, shrink } from '@rider/route';

/** The middle of the picture, and how many pixels a metre has. */
export interface View {
  at: Point;
  scale: number;
}
export interface Stone {
  id: string;
  at: Point;
  label: string;
  kind: 'next' | 'open' | 'done' | 'missed' | 'home';
}
export interface Drawing {
  stones: Stone[];
  line: Float64Array | null;
  me: Point | null;
}

/** From which scale on a kind of road is drawn, and how wide it is in metres. */
const LOOK: Record<Kind, { from: number; wide: number }> = {
  trunk: { from: 0, wide: 22 },
  primary: { from: 0, wide: 18 },
  secondary: { from: 0, wide: 15 },
  tertiary: { from: 0.025, wide: 12 },
  unclassified: { from: 0.06, wide: 8 },
  residential: { from: 0.07, wide: 8 },
  living_street: { from: 0.12, wide: 6 },
  service: { from: 0.2, wide: 5 },
};
const COLOURS = {
  land: '#dfe3dc',
  edge: '#aab2ab',
  road: '#ffffff',
  large: '#fff1c4',
  name: '#4a5650',
  area: '#2f3a36',
  way: '#0a4ea3',
  stone: '#ffffff',
  cap: '#ffc72c',
  ink: '#14181a',
  good: '#0b6b3a',
  bad: '#b3261e',
};
const SMALLEST = 0.012;
const LARGEST = 3;
export const limited = (scale: number) => Math.min(LARGEST, Math.max(SMALLEST, scale));

/** A map of a town that draws itself. There are no pictures to load, so it works everywhere. */
export class Sheet {
  readonly #town: Packed;
  /** Metres to the east and north of the first corner. */
  readonly #xy: Float32Array;
  readonly #boxes: Float32Array;
  readonly #base: Point;
  readonly #narrow: number;
  readonly #byKind: number[][];

  constructor(town: Packed) {
    this.#town = town;
    const { corners, starts, line, kinds } = town;
    this.#base = { lat: corners[0] ?? 0, lon: corners[1] ?? 0 };
    this.#narrow = shrink(this.#base.lat);
    this.#xy = new Float32Array(corners.length);
    for (let i = 0; i < corners.length; i += 2) {
      const at = { lat: corners[i] as number, lon: corners[i + 1] as number };
      [this.#xy[i], this.#xy[i + 1]] = this.#metres(at);
    }
    this.#byKind = KINDS.map(() => []);
    this.#boxes = new Float32Array(kinds.length * 4);
    for (let r = 0; r < kinds.length; r++) {
      this.#byKind[kinds[r] as number]?.push(r);
      const box = [Infinity, Infinity, -Infinity, -Infinity] as [number, number, number, number];
      for (let k = starts[r] as number; k < (starts[r + 1] as number); k++) {
        const [x, y] = this.#corner(line[k] as number);
        box[0] = Math.min(box[0], x);
        box[1] = Math.min(box[1], y);
        box[2] = Math.max(box[2], x);
        box[3] = Math.max(box[3], y);
      }
      this.#boxes.set(box, r * 4);
    }
  }

  #metres({ lat, lon }: Point): [number, number] {
    return [(lon - this.#base.lon) * DEGREE * this.#narrow, (lat - this.#base.lat) * DEGREE];
  }
  #corner(i: number): [number, number] {
    return [this.#xy[i * 2] as number, this.#xy[i * 2 + 1] as number];
  }

  /** The view that shows all these places. */
  around(places: readonly Point[], width: number, height: number): View {
    const all = places.map((at) => this.#metres(at));
    const [xs, ys] = [all.map(([x]) => x), all.map(([, y]) => y)];
    const [left, right] = [Math.min(...xs), Math.max(...xs)];
    const [low, high] = [Math.min(...ys), Math.max(...ys)];
    const fit = Math.min((width - 70) / (right - left + 1), (height - 90) / (high - low + 1));
    return {
      at: this.#point((left + right) / 2, (low + high) / 2),
      scale: Math.min(0.6, limited(fit)),
    };
  }
  #point(x: number, y: number): Point {
    return {
      lat: this.#base.lat + y / DEGREE,
      lon: this.#base.lon + x / DEGREE / this.#narrow,
    };
  }

  /** The place under a pixel. */
  under(view: View, dx: number, dy: number): Point {
    const [x, y] = this.#metres(view.at);
    return this.#point(x + dx / view.scale, y - dy / view.scale);
  }

  draw(pen: CanvasRenderingContext2D, view: View, width: number, height: number, what: Drawing) {
    const { scale } = view;
    const [mx, my] = this.#metres(view.at);
    const spot = ([x, y]: [number, number]): [number, number] => [
      width / 2 + (x - mx) * scale,
      height / 2 - (y - my) * scale,
    ];
    pen.fillStyle = COLOURS.land;
    pen.fillRect(0, 0, width, height);
    pen.lineCap = 'round';
    pen.lineJoin = 'round';

    const [w, h] = [width / 2 / scale, height / 2 / scale];
    const seen = (r: number) =>
      (this.#boxes[r * 4] as number) < mx + w &&
      (this.#boxes[r * 4 + 2] as number) > mx - w &&
      (this.#boxes[r * 4 + 1] as number) < my + h &&
      (this.#boxes[r * 4 + 3] as number) > my - h;
    const shown: number[][] = KINDS.map((kind, k) =>
      scale >= LOOK[kind].from ? (this.#byKind[k] as number[]).filter(seen) : [],
    );
    // Small roads first, so that the large ones lie on top. The dark edges are below all of them.
    for (const edge of [true, false]) {
      for (let k = KINDS.length - 1; k >= 0; k--) {
        const kind = KINDS[k] as Kind;
        const roads = shown[k] as number[];
        const wide = Math.max(k < 3 ? 2.4 : k < 4 ? 1.8 : 1, LOOK[kind].wide * scale);
        if (!roads.length || (edge && wide < 1.7)) continue;
        pen.beginPath();
        for (const r of roads) this.#trace(pen, r, spot);
        pen.lineWidth = edge ? wide + 1.6 : wide;
        pen.strokeStyle = edge ? COLOURS.edge : k < 2 ? COLOURS.large : COLOURS.road;
        pen.stroke();
      }
    }
    if (what.line) this.#way(pen, what.line, spot);
    const boxes = what.stones.map(({ at }) => {
      const [x, y] = spot(this.#metres(at));
      return [x - 15, y - 34, x + 15, y + 4] as Box;
    });
    this.#names(pen, shown, view, spot, boxes, width, height);
    if (what.me) {
      const [x, y] = spot(this.#metres(what.me));
      disc(pen, x, y, 9, '#fff');
      disc(pen, x, y, 6.5, COLOURS.way);
    }
    const rank = { done: 0, missed: 1, home: 2, open: 3, next: 4 };
    for (const stone of [...what.stones].sort((a, b) => rank[a.kind] - rank[b.kind])) {
      milestone(pen, ...spot(this.#metres(stone.at)), stone);
    }
  }

  #trace(pen: CanvasRenderingContext2D, r: number, spot: Spotter) {
    const { starts, line } = this.#town;
    const from = starts[r] as number;
    for (let k = from; k < (starts[r + 1] as number); k++) {
      const [x, y] = spot(this.#corner(line[k] as number));
      if (k === from) pen.moveTo(x, y);
      else pen.lineTo(x, y);
    }
  }

  #way(pen: CanvasRenderingContext2D, line: Float64Array, spot: Spotter) {
    pen.beginPath();
    for (let i = 0; i < line.length; i += 2) {
      const at = { lat: line[i] as number, lon: line[i + 1] as number };
      const [x, y] = spot(this.#metres(at));
      if (i) pen.lineTo(x, y);
      else pen.moveTo(x, y);
    }
    pen.lineWidth = 8;
    pen.strokeStyle = '#fff';
    pen.stroke();
    pen.lineWidth = 4.5;
    pen.strokeStyle = COLOURS.way;
    pen.stroke();
  }

  /** Writes names where there is room for them. */
  #names(
    pen: CanvasRenderingContext2D,
    shown: number[][],
    { scale }: View,
    spot: Spotter,
    taken: Box[],
    width: number,
    height: number,
  ) {
    const put = (text: string, x: number, y: number, turn: number, room: number) => {
      const half = pen.measureText(text).width / 2;
      if (half * 2 > room) return false;
      const [w, h] = [Math.abs(Math.cos(turn)) * half + 8, Math.abs(Math.sin(turn)) * half + 8];
      const box: Box = [x - w, y - h, x + w, y + h];
      if (box[0] < 0 || box[1] < 0 || box[2] > width || box[3] > height) return false;
      if (taken.some((one) => meet(one, box))) return false;
      taken.push(box);
      pen.save();
      pen.translate(x, y);
      pen.rotate(turn);
      pen.strokeText(text, 0, 0);
      pen.fillText(text, 0, 0);
      pen.restore();
      return true;
    };
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.strokeStyle = 'rgb(255 255 255 / 0.9)';
    pen.lineWidth = 3.5;
    pen.fillStyle = COLOURS.area;
    pen.font = '750 14px "Overpass Variable", sans-serif';
    let left = scale < 0.03 ? 14 : 30;
    for (const { name, at } of this.#town.places) {
      if (left && put(name, ...spot(this.#metres(at)), 0, Infinity)) left -= 1;
    }
    pen.fillStyle = COLOURS.name;
    pen.font = '600 12px "Overpass Variable", sans-serif';
    const { names, named, starts, line } = this.#town;
    const written = new Set<string>();
    left = 26;
    for (const r of shown.slice(0, scale > 0.3 ? KINDS.length : 4).flat()) {
      const name = names[named[r] as number];
      if (!left) break;
      if (!name || written.has(name)) continue;
      // The middle of the road, and the direction there.
      const k = ((starts[r] as number) + (starts[r + 1] as number)) >> 1;
      const [ax, ay] = spot(this.#corner(line[Math.max(starts[r] as number, k - 1)] as number));
      const [bx, by] = spot(this.#corner(line[k] as number));
      const turn = Math.atan((by - ay) / (bx - ax || 1e-6));
      const box = this.#boxes.subarray(r * 4, r * 4 + 4) as unknown as Box;
      const room = Math.hypot(box[2] - box[0], box[3] - box[1]) * scale;
      if (!put(name, (ax + bx) / 2, (ay + by) / 2, turn, room)) continue;
      written.add(name);
      left -= 1;
    }
  }
}

type Spotter = (metres: [number, number]) => [number, number];
type Box = [number, number, number, number];
const meet = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

function disc(pen: CanvasRenderingContext2D, x: number, y: number, size: number, colour: string) {
  pen.beginPath();
  pen.arc(x, y, size, 0, Math.PI * 2);
  pen.fillStyle = colour;
  pen.fill();
}

/** A stone as it stands at the side of a road: white, with a yellow cap and a black number. */
function milestone(pen: CanvasRenderingContext2D, x: number, y: number, { label, kind }: Stone) {
  if (kind === 'done' || kind === 'missed') {
    disc(pen, x, y, 7, '#fff');
    disc(pen, x, y, 5, kind === 'done' ? COLOURS.good : COLOURS.bad);
    return;
  }
  const size = kind === 'next' ? 1.35 : 1;
  const [w, h] = [12 * size, 31 * size];
  const shape = () => {
    pen.beginPath();
    pen.moveTo(x - w, y);
    pen.lineTo(x - w, y - h + w);
    pen.arc(x, y - h + w, w, Math.PI, 0);
    pen.lineTo(x + w, y);
    pen.closePath();
  };
  shape();
  pen.fillStyle = kind === 'home' ? COLOURS.ink : COLOURS.stone;
  pen.fill();
  if (kind !== 'home') {
    pen.save();
    shape();
    pen.clip();
    pen.fillStyle = COLOURS.cap;
    pen.fillRect(x - w, y - h, w * 2, h * 0.4);
    pen.restore();
  }
  shape();
  pen.lineWidth = 2;
  pen.strokeStyle = COLOURS.ink;
  pen.stroke();
  pen.fillStyle = kind === 'home' ? '#fff' : COLOURS.ink;
  pen.textAlign = 'center';
  pen.textBaseline = 'alphabetic';
  pen.font = `800 ${(label.length > 2 ? 11 : 15) * size}px "Overpass Variable", sans-serif`;
  pen.fillText(label, x, y - 4.5 * size);
}
