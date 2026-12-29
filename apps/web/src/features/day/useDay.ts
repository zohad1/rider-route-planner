import { type Packed, type Point, readTown } from '@rider/route';
import { useCallback, useEffect, useRef, useState } from 'react';
import { keptFor, loadTown, mapFor } from '../../lib/api.ts';
import {
  type Day,
  emptyDay,
  getDay,
  getTown,
  type Stop,
  saveDay,
  saveTown,
  type TownFile,
} from '../../lib/store.ts';

export interface Town extends TownFile {
  packed: Packed;
}
export interface Days {
  /** Undefined until it is read, and null if there is none. */
  day: Day | null | undefined;
  town: Town | null;
  /** Is the map on its way, and why did it not come? */
  loading: boolean;
  problem: string;
  change: (next: (day: Day) => Day) => void;
  add: (stops: Stop[]) => Promise<void>;
  /** Loads the map for these places, or finds it on the phone. */
  need: (places: readonly Point[]) => Promise<void>;
  /** Begins a day with a town that is there already. */
  begin: (day: Day, town: TownFile | null) => Promise<void>;
  undo: (() => void) | null;
  /** What the last change was, if it can be undone. */
  said: string;
  /** A change that can be undone. */
  mark: (said: string, next: (day: Day) => Day) => void;
}

/** Places that say which map is needed. */
export const placesOf = (day: Day): Point[] =>
  [day.home, day.from, ...day.stops.map(({ at }) => at)].filter((at) => at !== null);

export function useDay(): Days {
  const [day, setDay] = useState<Day | null>();
  const [town, setTown] = useState<Town | null>(null);
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState('');
  const [before, setBefore] = useState<{ said: string; day: Day } | null>(null);
  const now = useRef<Day | null>(null);

  const put = useCallback((next: Day | null) => {
    now.current = next;
    setDay(next);
    void saveDay(next);
  }, []);
  const use = useCallback((file: TownFile | null) => {
    setTown(file && { ...file, packed: readTown(file.file) });
  }, []);

  useEffect(() => {
    let gone = false;
    (async () => {
      const saved = (await getDay()) ?? null;
      const file = saved?.town ? await getTown(saved.town) : null;
      if (gone) return;
      if (file) use(file);
      now.current = saved;
      setDay(saved);
    })().catch(() => setDay(null));
    return () => {
      gone = true;
    };
  }, [use]);

  const change = useCallback(
    (next: (day: Day) => Day) => {
      setBefore(null);
      put(next(now.current ?? emptyDay()));
    },
    [put],
  );
  const need = useCallback(
    async (places: readonly Point[]) => {
      setLoading(true);
      setProblem('');
      try {
        const { middle, km } = mapFor(places);
        const file = (await keptFor(places)) ?? (await loadTown(middle, km));
        use(file);
        put({ ...(now.current ?? emptyDay()), town: file.id });
      } catch (error) {
        setProblem((error as Error).message);
      } finally {
        setLoading(false);
      }
    },
    [put, use],
  );
  const add = useCallback(
    async (stops: Stop[]) => {
      const old = now.current ?? emptyDay();
      const next = { ...old, stops: [...old.stops, ...stops] };
      setBefore(null);
      put(next);
      const places = placesOf(next);
      const kept = old.town && (await getTown(old.town));
      // The town of an example is not a real one, so it stays.
      if (kept && (!kept.km || (await keptFor(places))?.id === kept.id)) return;
      if (places.length) await need(places);
    },
    [put, need],
  );
  const begin = useCallback(
    async (next: Day, file: TownFile | null) => {
      if (file) await saveTown(file);
      use(file);
      setProblem('');
      setBefore(null);
      put(next.stops.length ? next : null);
    },
    [put, use],
  );
  const mark = useCallback(
    (said: string, next: (day: Day) => Day) => {
      const old = now.current;
      if (!old) return;
      put(next(old));
      setBefore({ said, day: old });
    },
    [put],
  );
  const undo = before
    ? () => {
        put(before.day);
        setBefore(null);
      }
    : null;
  return {
    day,
    town,
    loading,
    problem,
    change,
    add,
    need,
    begin,
    undo,
    said: before?.said ?? '',
    mark,
  };
}
