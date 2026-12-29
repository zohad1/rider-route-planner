import type { Stop } from '../../lib/store.ts';
import { count, distance, money } from '../../lib/words.ts';
import styles from './Day.module.css';
import type { Days } from './useDay.ts';

interface Props {
  days: Days;
  over: Stop[];
  open: number;
}

/** What is over: the money to hand in, and those who were not at home. */
export function Evening({ days, over, open }: Props) {
  const { change, day } = days;
  const done = over.filter(({ state }) => state === 'done');
  const missed = over.filter(({ state }) => state === 'missed');
  const cash = done.reduce((sum, stop) => sum + stop.cash, 0);
  const again = (id: string) =>
    change((old) => ({
      ...old,
      stops: old.stops.map((stop) => (stop.id === id ? { ...stop, state: 'open' } : stop)),
    }));
  return (
    <section className={styles.evening}>
      <h2>{open ? 'Until now' : 'All stops are over'}</h2>
      <dl>
        <div>
          <dt>Delivered</dt>
          <dd>{done.length}</dd>
        </div>
        <div>
          <dt>Ridden</dt>
          <dd>{distance(day?.metres ?? 0)}</dd>
        </div>
        <div>
          <dt>Money collected</dt>
          <dd>{money(cash)}</dd>
        </div>
      </dl>
      {missed.length > 0 && (
        <ul>
          {missed.map(({ id, text }) => (
            <li key={id}>
              <span>{text}: nobody there</span>
              <button type="button" className="link" onClick={() => again(id)}>
                Try again<span className="hidden">: {text}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {cash > 0 && (
        <details>
          <summary>Who paid what</summary>
          <ul>
            {done
              .filter((stop) => stop.cash > 0)
              .map((stop) => (
                <li key={stop.id}>
                  <span>{stop.text}</span>
                  <span>{money(stop.cash)}</span>
                </li>
              ))}
          </ul>
        </details>
      )}
      {!open && <p>{count(over.length, 'stop')} today. Ride home safely.</p>}
    </section>
  );
}
