import { useEffect, useMemo, useRef, useState } from 'react';
import type { Answer, Question } from '../../lib/planner.worker.ts';
import type { Day } from '../../lib/store.ts';
import { minutesNow } from '../../lib/words.ts';
import type { Town } from './useDay.ts';

export interface Plan extends Answer {
  /** Milliseconds, as from Date.now. The times of the plan count from here. */
  at: number;
}
/** After so long the plan gets a new look at the clock. */
const FRESH = 3 * 60_000;

/** Asks for the best order whenever something changes. */
export function usePlan(day: Day | null, town: Town | null): Plan | null {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [tick, setTick] = useState(0);
  const worker = useRef<Worker | null>(null);
  const number = useRef(0);
  const asked = useRef(0);

  useEffect(() => {
    if (!town) return;
    const one = new Worker(new URL('../../lib/planner.worker.ts', import.meta.url), {
      type: 'module',
    });
    one.onmessage = ({ data }: MessageEvent<Answer>) => {
      if (data.number === number.current) setPlan({ ...data, at: asked.current });
    };
    one.postMessage(town.file);
    worker.current = one;
    return () => {
      one.terminate();
      worker.current = null;
    };
  }, [town]);

  useEffect(() => {
    const again = () => {
      if (!document.hidden && Date.now() - asked.current > FRESH) setTick((old) => old + 1);
    };
    const timer = setInterval(again, FRESH);
    document.addEventListener('visibilitychange', again);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', again);
    };
  }, []);

  /** Only what matters for the way. A new name does not need a new plan. */
  const question = useMemo(() => {
    if (!day?.from) return null;
    const stops = day.stops.flatMap(({ id, at, until, state }) =>
      at && state === 'open' ? [{ id, at, until }] : [],
    );
    return JSON.stringify({
      from: day.from,
      end: day.back ? day.home : null,
      stay: day.stay * 60,
      stops,
    });
  }, [day]);

  // A new tick or town asks again.
  useEffect(() => {
    if (!question || !worker.current) return setPlan(null);
    const now = Date.now();
    const parts = JSON.parse(question) as Omit<Question, 'number'>;
    asked.current = now;
    number.current += 1;
    const minute = minutesNow(now);
    worker.current.postMessage({
      ...parts,
      number: number.current,
      stops: parts.stops.map((stop) => ({
        ...stop,
        until: stop.until === null ? null : (stop.until - minute) * 60,
      })),
    } satisfies Question);
  }, [question, tick, town]);

  return plan;
}
