import type { Stop } from '../../lib/store.ts';
import { clock, clockAt, distance, money } from '../../lib/words.ts';
import styles from './Day.module.css';
import type { Planned } from './DayPage.tsx';

interface Props {
  planned: Planned;
  /** Null takes the stop out of the day. */
  onEdit: (part: Partial<Stop> | null) => void;
}

const asTime = (minutes: number | null) =>
  minutes === null
    ? ''
    : `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
const fromTime = (text: string) => {
  const [hour, minute] = text.split(':').map(Number);
  return text ? (hour as number) * 60 + (minute as number) : null;
};

/** One of the later stops. It opens to change it. */
export function StopRow({ planned, onEdit }: Props) {
  const { stop, number, time, metres, late } = planned;
  const { id, text, phone, cash, until } = stop;
  return (
    <li>
      <details className={styles.row}>
        <summary>
          <span className="stone">{number}</span>
          <span className={styles.what}>
            <strong>{text}</strong>
            <span className={late ? styles.late : undefined}>
              {[
                late && until !== null
                  ? `Late: ${clockAt(time)}, promised by ${clock(until)}`
                  : until !== null
                    ? `${clockAt(time)}, promised by ${clock(until)}`
                    : clockAt(time),
                distance(metres),
                cash > 0 && `collect ${money(cash)}`,
              ]
                .filter(Boolean)
                .join(', ')}
            </span>
          </span>
        </summary>
        <div className={styles.fields}>
          <label>
            What
            <input value={text} onChange={({ target }) => onEdit({ text: target.value })} />
          </label>
          <label>
            Phone
            <input
              type="tel"
              value={phone}
              onChange={({ target }) => onEdit({ phone: target.value.replace(/[^\d+]/g, '') })}
            />
          </label>
          <label>
            Collect
            <input
              inputMode="numeric"
              value={cash || ''}
              onChange={({ target }) =>
                onEdit({ cash: Number(target.value.replace(/\D/g, '').slice(0, 9)) })
              }
            />
          </label>
          <label>
            Promised by
            <input
              type="time"
              value={asTime(until)}
              onChange={({ target }) => onEdit({ until: fromTime(target.value) })}
            />
          </label>
          <a href={`#/place/${id}`}>Change the place</a>
          <button type="button" className="link" onClick={() => onEdit(null)}>
            Take it out
          </button>
        </div>
      </details>
    </li>
  );
}
