import type { Packed, Point } from '@rider/route';
import { type KeyboardEvent, type PointerEvent, useEffect, useMemo, useRef, useState } from 'react';
import styles from './Map.module.css';
import { type Drawing, limited, Sheet, type View } from './sheet.ts';

interface Props {
  town: Packed;
  drawing: Drawing;
  /** What the picture shows, in words. */
  label: string;
  /** The map shows these places when `focus` changes. */
  places: readonly Point[];
  focus: string;
  /** Tells the place in the middle, to choose one. A pin stands there then. */
  onMiddle?: (at: Point) => void;
}

/** Pixels for a push of an arrow key. */
const PUSH = 60;

export function RoadMap({ town, drawing, label, places, focus, onMiddle }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const sheet = useMemo(() => new Sheet(town), [town]);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [view, setView] = useState<View | null>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const [fonts, setFonts] = useState(false);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const watch = new ResizeObserver(() =>
      setSize({ width: element.clientWidth, height: element.clientHeight }),
    );
    watch.observe(element);
    void document.fonts.load('800 15px "Overpass Variable"').then(() => setFonts(true));
    return () => watch.disconnect();
  }, []);

  const shown = useRef({ places, sheet });
  shown.current = { places, sheet };
  const { width, height } = size;
  // Only a new focus moves the map.
  useEffect(() => {
    const now = shown.current;
    if (width && now.places.length) setView(now.sheet.around(now.places, width, height));
  }, [focus, width, height, sheet]);

  useEffect(() => {
    if (view) onMiddle?.(view.at);
  }, [view, onMiddle]);

  // Loaded fonts change the picture.
  useEffect(() => {
    const pen = canvas.current?.getContext('2d');
    if (!pen || !view || !width) return;
    const frame = requestAnimationFrame(() => {
      const sharp = Math.min(3, devicePixelRatio || 1);
      pen.canvas.width = Math.round(width * sharp);
      pen.canvas.height = Math.round(height * sharp);
      pen.setTransform(sharp, 0, 0, sharp, 0, 0);
      sheet.draw(pen, view, width, height, drawing);
    });
    return () => cancelAnimationFrame(frame);
  }, [sheet, view, width, height, drawing, fonts]);

  /** Moves by pixels, and then makes larger around a point, counted from the middle. */
  const change = (dx: number, dy: number, factor = 1, x = 0, y = 0) =>
    setView((old) => {
      if (!old) return old;
      const scale = limited(old.scale * factor);
      const fixed = sheet.under(old, x - dx, y - dy);
      return { at: sheet.under({ at: fixed, scale }, -x, -y), scale };
    });

  const fromMiddle = (clientX: number, clientY: number) => {
    const { left, top } = box.current?.getBoundingClientRect() ?? { left: 0, top: 0 };
    return { x: clientX - left - width / 2, y: clientY - top - height / 2 };
  };
  const move = (event: PointerEvent) => {
    const old = fingers.current.get(event.pointerId);
    if (!old) return;
    const now = fromMiddle(event.clientX, event.clientY);
    const other = [...fingers.current].find(([id]) => id !== event.pointerId)?.[1];
    if (other) {
      const wide = (a: typeof now) => Math.hypot(a.x - other.x, a.y - other.y) || 1;
      const dx = (now.x - old.x) / 2;
      const dy = (now.y - old.y) / 2;
      change(dx, dy, wide(now) / wide(old), (now.x + other.x) / 2, (now.y + other.y) / 2);
    } else change(now.x - old.x, now.y - old.y);
    fingers.current.set(event.pointerId, now);
  };
  const lift = (event: PointerEvent) => fingers.current.delete(event.pointerId);

  // React listens to the wheel in a way that cannot stop the page from scrolling.
  const wheel = useRef<(event: WheelEvent) => void>(null);
  wheel.current = (event) => {
    event.preventDefault();
    const { x, y } = fromMiddle(event.clientX, event.clientY);
    change(0, 0, Math.exp(-event.deltaY * 0.0016), x, y);
  };
  useEffect(() => {
    const element = canvas.current;
    const listen = (event: WheelEvent) => wheel.current?.(event);
    element?.addEventListener('wheel', listen, { passive: false });
    return () => element?.removeEventListener('wheel', listen);
  }, []);

  const press = (event: KeyboardEvent) => {
    const step = {
      ArrowLeft: [PUSH, 0, 1],
      ArrowRight: [-PUSH, 0, 1],
      ArrowUp: [0, PUSH, 1],
      ArrowDown: [0, -PUSH, 1],
      '+': [0, 0, 1.4],
      '-': [0, 0, 1 / 1.4],
    }[event.key];
    if (!step) return;
    event.preventDefault();
    change(...(step as [number, number, number]));
  };

  return (
    <div ref={box} className={styles.map}>
      <canvas
        ref={canvas}
        // The arrow keys move the map.
        tabIndex={0}
        role="img"
        aria-label={`${label} Move it with the arrow keys, plus and minus.`}
        onKeyDown={press}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          fingers.current.set(event.pointerId, fromMiddle(event.clientX, event.clientY));
        }}
        onPointerMove={move}
        onPointerUp={lift}
        onPointerCancel={lift}
      />
      {onMiddle && <span className={styles.pin} aria-hidden="true" />}
      <div className={styles.buttons}>
        <button type="button" aria-label="Larger" onClick={() => change(0, 0, 1.5)}>
          +
        </button>
        <button type="button" aria-label="Smaller" onClick={() => change(0, 0, 1 / 1.5)}>
          −
        </button>
      </div>
      <a
        className={styles.source}
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer"
      >
        © OpenStreetMap contributors
      </a>
    </div>
  );
}
