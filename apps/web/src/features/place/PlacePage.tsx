import { Finder, type Hit, type Point, readChat } from '@rider/route';
import { useCallback, useMemo, useRef, useState } from 'react';
import { whereAmI } from '../../lib/place.ts';
import type { Days, Town } from '../day/useDay.ts';
import { placesOf } from '../day/useDay.ts';
import { RoadMap } from '../map/RoadMap.tsx';
import styles from './Place.module.css';

interface Props {
  days: Days;
  town: Town;
  /** A stop, or 'start' for the place where the day begins. */
  id: string;
}

/** Puts a delivery on the map: by its address, or by moving the map under a pin. */
export default function PlacePage({ days, town, id }: Props) {
  const { change, day, need } = days;
  const stop = day?.stops.find((one) => one.id === id);
  const start = id === 'start';
  const [text, setText] = useState(stop?.text ?? '');
  const [chosen, setChosen] = useState<Point | null>((start ? day?.from : stop?.at) ?? null);
  const [problem, setProblem] = useState('');
  const middle = useRef<Point | null>(null);
  const finder = useMemo(() => new Finder(town.packed), [town]);
  const others = useMemo(() => (day ? placesOf(day) : []), [day]);
  const near = day?.from ?? town.middle;
  const link = useMemo(() => readChat(text, near)[0]?.at ?? null, [text, near]);
  const hits: Hit[] = useMemo(
    () => (link ? [{ name: 'The place in this link', at: link }] : finder.find(text, near)),
    [finder, text, near, link],
  );
  const onMiddle = useCallback((at: Point) => {
    middle.current = at;
  }, []);
  const drawing = useMemo(
    () => ({
      stones: others.map((at, i) => ({ id: String(i), at, label: '', kind: 'done' as const })),
      line: null,
      me: null,
    }),
    [others],
  );
  const places = chosen ? [chosen] : others.length ? others : [town.middle];

  if (!day || (!stop && !start)) {
    return (
      <main className={styles.lost}>
        <h1>This delivery is not in your day.</h1>
        <a className="button" href="#/">
          Back to the day
        </a>
      </main>
    );
  }
  const put = async () => {
    const at = middle.current;
    if (!at) return;
    change((old) =>
      start
        ? { ...old, home: at, from: at }
        : {
            ...old,
            stops: old.stops.map((one) => (one.id === id ? { ...one, at, link: null } : one)),
          },
    );
    location.hash = '#/';
    if (town.km && !start) await need([...others, at]);
  };
  const here = () =>
    whereAmI().then(
      (at) => {
        setProblem('');
        setChosen(at);
      },
      ({ message }) => setProblem(message),
    );

  return (
    <main className={styles.page}>
      <section className={styles.panel}>
        <a href="#/">Back to the day</a>
        <h1>{start ? 'Where do you start?' : 'Where is this?'}</h1>
        {stop && <p>{stop.text}</p>}
        {stop?.link && (
          <p>
            <a href={stop.link} target="_blank" rel="noreferrer">
              Open the link of the customer
            </a>
            , and look where it is.
          </p>
        )}
        <label htmlFor="find">
          <h2>Find a street or an area</h2>
        </label>
        <input
          id="find"
          type="search"
          value={text}
          autoComplete="off"
          onChange={({ target }) => setText(target.value)}
        />
        {hits.length > 0 ? (
          <ul className={styles.hits} aria-label="Places with this name">
            {hits.map(({ name, at }) => (
              <li key={`${name}${at.lat}`}>
                <button type="button" onClick={() => setChosen({ ...at })}>
                  {name}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          text.length > 2 && (
            <p>The map does not know this name. Move the map until the pin is right.</p>
          )
        )}
        {start && (
          <button type="button" className="button quiet" onClick={here}>
            Where I am now
          </button>
        )}
        {problem && (
          <p className="warning" role="alert">
            {problem}
          </p>
        )}
      </section>
      <div className={styles.map}>
        <RoadMap
          town={town.packed}
          drawing={drawing}
          label="A map with a pin in the middle."
          places={places}
          focus={chosen ? `${chosen.lat},${chosen.lon},${hits.length}` : 'all'}
          onMiddle={onMiddle}
        />
        <button type="button" className={`button cap ${styles.put}`} onClick={put}>
          {start ? 'Start at the pin' : 'It is at the pin'}
        </button>
      </div>
    </main>
  );
}
