import { clock, clockAt, distance, messageLink, money } from '../../lib/words.ts';
import styles from './Day.module.css';
import type { Planned } from './DayPage.tsx';

interface Props {
  planned: Planned;
  onDone: () => void;
  onMissed: () => void;
}

/** Everything that is needed for the stop that comes now. */
export function NextStop({ planned, onDone, onMissed }: Props) {
  const { stop, number, time, metres, late } = planned;
  const { at, text, phone, cash, until } = stop;
  const goal = at ? `${at.lat.toFixed(6)},${at.lon.toFixed(6)}` : '';
  return (
    <section className={styles.next} aria-labelledby="next">
      <span className="stone" aria-hidden="true">
        {number}
      </span>
      <div className={styles.what}>
        <h2 id="next">{text}</h2>
        <p>
          {distance(metres)}, there at about {clockAt(time)}
        </p>
        {until !== null && (
          <p className={late ? styles.late : undefined}>
            {late ? `Late: promised by ${clock(until)}` : `Promised by ${clock(until)}`}
          </p>
        )}
        {cash > 0 && (
          <p>
            Collect <strong>{money(cash)}</strong>
          </p>
        )}
      </div>
      <a
        className={`button ${styles.wide}`}
        href={`https://www.google.com/maps/dir/?api=1&destination=${goal}`}
        target="_blank"
        rel="noreferrer"
      >
        Go there with Google Maps
      </a>
      {phone && (
        <>
          <a className="button quiet" href={`tel:${phone}`}>
            Call
          </a>
          <a
            className="button quiet"
            href={messageLink(phone, Math.max(60, (time - Date.now()) / 1000))}
            target="_blank"
            rel="noreferrer"
          >
            On my way
          </a>
        </>
      )}
      <button type="button" className="button good" onClick={onDone}>
        Delivered
      </button>
      <button type="button" className="button quiet" onClick={onMissed}>
        Nobody there
      </button>
    </section>
  );
}
