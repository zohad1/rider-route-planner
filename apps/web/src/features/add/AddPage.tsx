import { type Found, pack, readChat, writeTown } from '@rider/route';
import { messagesFrom, townFrom } from '@rider/route/example';
import { type FormEvent, useMemo, useState } from 'react';
import { openLinks } from '../../lib/api.ts';
import { emptyDay, type Stop } from '../../lib/store.ts';
import { clock, count, money } from '../../lib/words.ts';
import type { Days } from '../day/useDay.ts';
import styles from './Add.module.css';

const EXAMPLE = `Ayesha, 0300 1234567, Rs 2,450
https://maps.app.goo.gl/...

Bilal, House 5, Street 12, G-9/1, before 3pm`;

const stopFrom = ({ text, phone, cash, until, at, link }: Found): Stop => ({
  id: crypto.randomUUID().slice(0, 8),
  text: text || phone || 'Delivery',
  phone,
  cash,
  until,
  at,
  link,
  state: 'open',
});

/** Reads deliveries from copied messages. It is also the first page. */
export default function AddPage({ days }: { days: Days }) {
  const { day, town, add, begin } = days;
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const first = !day?.stops.length;
  const near = day?.from ?? town?.middle ?? null;
  const found = useMemo(
    () => readChat(text, near).filter((one) => one.text || one.at || one.link || one.phone),
    [text, near],
  );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!found.length || busy) return;
    setBusy(true);
    const opened = await openLinks(found.map(stopFrom));
    location.hash = '#/';
    await add(opened);
    setBusy(false);
  };

  const example = async () => {
    const middle = { lat: 33.6844, lon: 73.0479 };
    const seed = 1 + Math.floor(Math.random() * 1e6);
    const made = townFrom(seed, middle, 5);
    const stops = readChat(messagesFrom(seed, made, 18), middle).map(stopFrom);
    const file = { id: 'example', file: writeTown(pack(made)), middle, km: 0 };
    await begin({ ...emptyDay(), stops, home: middle, from: middle, town: file.id }, file);
    location.hash = '#/';
  };

  return (
    <main className={styles.page}>
      {first ? (
        <header className={styles.hero}>
          <h1>All your drops. One good order.</h1>
          <p>
            Paste the messages of your customers. You get the shortest way through all of them, on
            real roads. Once the map is on your phone, it works without internet.
          </p>
        </header>
      ) : (
        <header className={styles.head}>
          <a href="#/">Back to the day</a>
          <h1>Add deliveries</h1>
        </header>
      )}
      <form className={styles.form} onSubmit={submit}>
        <label htmlFor="deliveries">
          <h2>Paste your deliveries</h2>
        </label>
        <p id="how">
          Messages from WhatsApp, a list, or one below the other. Links of Google Maps, Plus Codes,
          numbers of a place, or only an address.
        </p>
        <textarea
          id="deliveries"
          aria-describedby="how"
          rows={7}
          value={text}
          placeholder={EXAMPLE}
          onChange={({ target }) => setText(target.value)}
        />
        <button type="submit" className="button" disabled={!found.length || busy}>
          {busy
            ? 'Looking for the places'
            : found.length
              ? `Add ${count(found.length, 'delivery', 'deliveries')}`
              : 'Add'}
        </button>
        {first && (
          <button type="button" className="link" onClick={example}>
            Try a made-up day with 18 deliveries
          </button>
        )}
      </form>
      {found.length > 0 && (
        <section className={styles.found} aria-label="What was found">
          <ol>
            {found.map((one, i) => (
              // The text is all there is.
              <li key={i}>
                <strong>{one.text || 'No name'}</strong>
                <span>
                  {[
                    one.at ? 'place found' : one.link ? 'link to open' : 'only an address',
                    one.phone,
                    one.cash > 0 && `${money(one.cash)} to collect`,
                    one.until !== null && `by ${clock(one.until)}`,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {first && (
        <footer className={styles.foot}>
          <p>
            Names, phone numbers and money stay on this phone. Only two things leave it: short
            links, to find out where they lead, and roughly where you ride, to load the roads.
          </p>
        </footer>
      )}
    </main>
  );
}
