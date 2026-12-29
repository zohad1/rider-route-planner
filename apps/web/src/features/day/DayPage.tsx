import type { Point } from '@rider/route';
import { useMemo } from 'react';
import { emptyDay, type Stop } from '../../lib/store.ts';
import { clockAt, count, distance, duration, minutesNow } from '../../lib/words.ts';
import { RoadMap } from '../map/RoadMap.tsx';
import styles from './Day.module.css';
import { Evening } from './Evening.tsx';
import { NextStop } from './NextStop.tsx';
import { Settings } from './Settings.tsx';
import { Start, TownNeeded } from './Setup.tsx';
import { StopRow } from './StopRow.tsx';
import { type Days, placesOf } from './useDay.ts';
import { usePlan } from './usePlan.ts';

/** A stop with its place in the plan. */
export interface Planned {
  stop: Stop;
  number: number;
  /** Milliseconds, when the rider gets there, and metres from the stop before. */
  time: number;
  metres: number;
  late: boolean;
}

/** The day of a rider: the next stop, the others in their order, and the map. */
export default function DayPage({ days }: { days: Days }) {
  const { town, change, mark, undo, said } = days;
  const day = days.day ?? emptyDay();
  const plan = usePlan(days.day ?? null, town);
  const { stops, from, home } = day;
  const over = stops.filter(({ state }) => state !== 'open');
  const open = stops.filter(({ state }) => state === 'open');
  const homeless = open.filter(({ at }) => !at);
  const lost = open.filter(({ id }) => plan?.lost.includes(id));

  const planned = useMemo<Planned[]>(() => {
    if (!plan) return [];
    const byId = new Map(stops.map((stop) => [stop.id, stop]));
    const list = plan.order.map((id, i) => ({ stop: byId.get(id), i }));
    // Between two plans, a stop can be over that is still in the old order.
    return list
      .filter(({ stop }) => stop?.state === 'open')
      .map(({ stop, i }, k) => {
        const time = plan.at + (plan.reached[i] as number) * 1000;
        const { until } = stop as Stop;
        return {
          stop: stop as Stop,
          number: over.length + k + 1,
          time,
          metres: plan.metres[i] as number,
          late: until !== null && minutesNow(time) > until,
        };
      });
  }, [plan, stops, over.length]);
  const [next, ...rest] = planned;
  const late = planned.filter((one) => one.late).length;

  const drawing = useMemo(
    () => ({
      stones: [
        ...(home ? [{ id: 'home', at: home, label: 'S', kind: 'home' as const }] : []),
        ...stops.flatMap(({ id, at, state }) =>
          at && state !== 'open' ? [{ id, at, label: '', kind: state }] : [],
        ),
        ...planned.map(({ stop, number }, i) => ({
          id: stop.id,
          at: stop.at as Point,
          label: String(number),
          kind: i ? ('open' as const) : ('next' as const),
        })),
      ],
      line: plan?.order.length ? plan.line : null,
      me: from !== home ? from : null,
    }),
    [stops, planned, plan, home, from],
  );

  const finish = (one: Planned, state: 'done' | 'missed') =>
    mark(`${one.stop.text}: ${state === 'done' ? 'delivered' : 'nobody was there'}.`, (old) => ({
      ...old,
      stops: old.stops.map((stop) => (stop.id === one.stop.id ? { ...stop, state } : stop)),
      from: one.stop.at,
      metres: old.metres + one.metres,
    }));
  const edit = (id: string, part: Partial<Stop> | null) =>
    change((old) => ({
      ...old,
      stops: old.stops.flatMap((stop) =>
        stop.id !== id ? [stop] : part ? [{ ...stop, ...part }] : [],
      ),
    }));

  const places = placesOf(day);
  const planning = plan ? !plan.done : Boolean(from && town && open.length > homeless.length);
  return (
    <main className={styles.page}>
      <h1 className="hidden">Your day</h1>
      <div className={styles.map}>
        {town ? (
          <RoadMap
            town={town.packed}
            drawing={drawing}
            label={`A map with ${count(planned.length, 'open stop')} and the way between them.`}
            places={places.length ? places : [town.middle]}
            focus={`${town.id} ${places.length}`}
          />
        ) : (
          <div className={styles.nomap} />
        )}
      </div>
      <div className={styles.panel}>
        {undo && (
          <p className={styles.undo} role="status">
            <span>{said}</span>
            <button type="button" className="link" onClick={undo}>
              Undo
            </button>
          </p>
        )}
        {!town && <TownNeeded days={days} places={places} />}
        {town && !from && <Start days={days} />}
        {homeless.length > 0 && town && (
          <section className={styles.homeless}>
            <h2>Where {homeless.length === 1 ? 'is this' : 'are these'}?</h2>
            <ul>
              {homeless.map(({ id, text }) => (
                <li key={id}>
                  <span>{text}</span>
                  <a className="button cap" href={`#/place/${id}`}>
                    Find it<span className="hidden">: {text}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
        {lost.length > 0 && (
          <div className="warning" role="alert">
            <p>
              {count(lost.length, 'delivery is', 'deliveries are')} not on this map:{' '}
              {lost.map(({ text }) => text).join(', ')}.
            </p>
            {town && town.km > 0 && (
              <button type="button" className="link" onClick={() => days.need(places)}>
                Load a larger map
              </button>
            )}
          </div>
        )}
        {planned.length > 0 && plan && (
          <header className={styles.summary}>
            <p>
              <strong>{count(planned.length, 'stop')}</strong>
              <strong>{distance(plan.long)}</strong>
              <strong>{duration(plan.seconds)}</strong>
            </p>
            <p aria-live="polite">
              {planning
                ? 'Looking for a shorter way'
                : late
                  ? `${count(late, 'stop')} will be late. No other order is better.`
                  : day.back
                    ? `Back at about ${clockAt(plan.at + plan.seconds * 1000)}`
                    : `Done at about ${clockAt(plan.at + plan.seconds * 1000)}`}
            </p>
          </header>
        )}
        {planning && !plan && <p role="status">Finding the best order</p>}
        {next && (
          <NextStop
            planned={next}
            onDone={() => finish(next, 'done')}
            onMissed={() => finish(next, 'missed')}
          />
        )}
        {rest.length > 0 && (
          <section>
            <h2>After that</h2>
            <ol className={styles.rows}>
              {rest.map((one) => (
                <StopRow
                  key={one.stop.id}
                  planned={one}
                  onEdit={(part) => edit(one.stop.id, part)}
                />
              ))}
            </ol>
          </section>
        )}
        {over.length > 0 && <Evening days={days} over={over} open={open.length} />}
        <div className={styles.actions}>
          <a className="button quiet" href="#/add">
            Add deliveries
          </a>
        </div>
        <Settings days={days} />
        <p className={styles.fine}>
          Times are for a motorbike. They do not know about traffic, closed roads or gates.
        </p>
      </div>
    </main>
  );
}
