import { useState } from 'react';
import { whereAmI } from '../../lib/place.ts';
import { emptyDay } from '../../lib/store.ts';
import styles from './Day.module.css';
import type { Days } from './useDay.ts';

const STAYS = [1, 2, 3, 4, 5, 7, 10, 15];

export function Settings({ days }: { days: Days }) {
  const { day, change, begin, need, town } = days;
  const [sure, setSure] = useState(false);
  const [problem, setProblem] = useState('');
  if (!day) return null;
  const here = () =>
    whereAmI().then(
      async (at) => {
        setProblem('');
        change((old) => ({ ...old, from: at, home: old.home ?? at }));
        const stops = day.stops.flatMap((stop) => (stop.state === 'open' ? (stop.at ?? []) : []));
        if (town?.km) await need([...stops, at]);
      },
      ({ message }) => setProblem(message),
    );
  return (
    <section className={styles.settings}>
      <h2>The day</h2>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={day.back}
          onChange={({ target }) => change((old) => ({ ...old, back: target.checked }))}
        />
        Ride back to the start at the end
      </label>
      <label className={styles.check}>
        <select
          value={day.stay}
          onChange={({ target }) => change((old) => ({ ...old, stay: Number(target.value) }))}
        >
          {STAYS.map((minutes) => (
            <option key={minutes}>{minutes}</option>
          ))}
        </select>
        minutes at each door
      </label>
      {day.from && (
        <div className={styles.pair}>
          <button type="button" className="button quiet" onClick={here}>
            Plan again from here
          </button>
          <a className="button quiet" href="#/place/start">
            Change the start
          </a>
        </div>
      )}
      {problem && (
        <p className="warning" role="alert">
          {problem}
        </p>
      )}
      {sure ? (
        <div className={styles.sure}>
          <p>All stops of this day will be gone. The map stays.</p>
          <button type="button" className="button" onClick={() => begin(emptyDay(), town)}>
            Yes, begin a new day
          </button>
          <button type="button" className="button quiet" onClick={() => setSure(false)}>
            No
          </button>
        </div>
      ) : (
        <button type="button" className="link" onClick={() => setSure(true)}>
          Begin a new day
        </button>
      )}
    </section>
  );
}
