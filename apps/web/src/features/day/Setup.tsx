import type { Point } from '@rider/route';
import { useState } from 'react';
import { mapFor, SIZES } from '../../lib/api.ts';
import { whereAmI } from '../../lib/place.ts';
import styles from './Day.module.css';
import type { Days } from './useDay.ts';

/** Asks for the map. Usually it is on its way already. */
export function TownNeeded({ days, places }: { days: Days; places: Point[] }) {
  const { loading, problem, need } = days;
  const [wrong, setWrong] = useState('');
  const around = () =>
    whereAmI().then(
      (at) => {
        setWrong('');
        // A little more than what is near, because nobody knows yet where the deliveries are.
        const side = 0.04;
        return need([
          { lat: at.lat - side, lon: at.lon - side },
          { lat: at.lat + side, lon: at.lon + side },
        ]);
      },
      ({ message }) => setWrong(message),
    );
  if (loading) {
    return (
      <section className={styles.card} role="status">
        <h2>Loading the roads</h2>
        <p>
          This happens once for each town, and takes up to half a minute. It is less than two
          megabytes.
        </p>
      </section>
    );
  }
  const message = wrong || problem;
  return (
    <section className={styles.card}>
      <h2>Which roads do you need?</h2>
      {message && (
        <p className="warning" role="alert">
          {message}
        </p>
      )}
      {places.length > 0 ? (
        <>
          <p>All deliveries are within {mapFor(places).km} kilometres.</p>
          <button type="button" className="button" onClick={() => need(places)}>
            Load their roads
          </button>
        </>
      ) : (
        <>
          <p>
            None of the deliveries has a place yet. Load the roads around you, and then find the
            addresses on them.
          </p>
          <button type="button" className="button" onClick={around}>
            Load the roads around me
          </button>
        </>
      )}
      <p className={styles.fine}>A map has a radius of at most {SIZES.at(-1)} kilometres.</p>
    </section>
  );
}

/** Asks where the day begins. */
export function Start({ days }: { days: Days }) {
  const { change, need, town } = days;
  const [problem, setProblem] = useState('');
  const here = () =>
    whereAmI().then(
      async (at) => {
        change((old) => ({ ...old, home: at, from: at }));
        const stops = days.day?.stops.flatMap((stop) => stop.at ?? []) ?? [];
        if (town?.km) await need([...stops, at]);
      },
      ({ message }) => setProblem(message),
    );
  return (
    <section className={styles.card}>
      <h2>Where do you start?</h2>
      {problem && (
        <p className="warning" role="alert">
          {problem}
        </p>
      )}
      <div className={styles.pair}>
        <button type="button" className="button" onClick={here}>
          Where I am now
        </button>
        <a className="button quiet" href="#/place/start">
          Choose on the map
        </a>
      </div>
    </section>
  );
}
