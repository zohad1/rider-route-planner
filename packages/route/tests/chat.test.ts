import { describe, expect, it } from 'vitest';
import { apart, readChat, readPlusCode } from '../src/index.ts';

const HERE = { lat: 33.6844, lon: 73.0479 };
const one = (text: string) => readChat(text, HERE)[0];

describe('places in links and texts', () => {
  it.each([
    'https://maps.google.com/?q=33.7012,73.0512',
    'https://www.google.com/maps/search/?api=1&query=33.7012%2C73.0512',
    'https://www.google.com/maps/@33.7012,73.0512,17z',
    'https://www.google.com/maps/place/Shop/@33.6,73.1,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d33.7012!4d73.0512',
    'https://maps.apple.com/?ll=33.7012,73.0512&q=Dropped%20Pin',
    'https://wa.me/ geo:33.7012,73.0512?z=16',
    'Ali 33.7012, 73.0512',
    '(33.7012 73.0512)',
  ])('%s', (text) => {
    expect(one(text)?.at).toEqual({ lat: 33.7012, lon: 73.0512 });
  });

  it('knows a link that only the internet can open', () => {
    expect(one('Ali https://maps.app.goo.gl/AbC123xyz')).toMatchObject({
      at: null,
      link: 'https://maps.app.goo.gl/AbC123xyz',
      text: 'Ali',
    });
  });

  it('reads Plus Codes, long and short', () => {
    // From the test data of the project that defines the codes.
    const place = { lat: 51.3701125, lon: -1.217765625 };
    for (const code of ['9C3W9QCJ+2VX', '9QCJ+2VX', 'CJ+2VX']) {
      expect(apart(readPlusCode(code, place) as typeof place, place)).toBeLessThan(4);
    }
    const zurich = { lat: 47.36559, lon: 8.524997 };
    expect(apart(readPlusCode('8FVC9G8F+6X', zurich) as typeof zurich, zurich)).toBeLessThan(12);
  });

  it('keeps a short code in the text while the town is not known', () => {
    const [found] = readChat('Ali 9QCJ+2VX Reading', null);
    expect(found).toMatchObject({ at: null, text: 'Ali 9QCJ+2VX Reading' });
    expect(readChat('Ali 9C3W9QCJ+2VX', null)[0]?.at?.lat).toBeCloseTo(51.37011, 4);
  });

  it('takes the nearest place for a short code at the edge of a square', () => {
    const near = { lat: 33.9995, lon: 72.9995 };
    for (const code of ['2222+22', 'XXXX+XX', '2X2X+22', 'X2X2+XX']) {
      const at = readPlusCode(code, near) as typeof near;
      expect(Math.abs(at.lat - near.lat)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(at.lon - near.lon)).toBeLessThanOrEqual(0.5);
    }
  });

  it('does not take a phone number, a price or a date for a place', () => {
    for (const text of [
      '0300-1234567',
      'Rs 1,500.00',
      '12.30.2026',
      '33.68 only',
      '99.1234, 200.1234',
    ]) {
      expect(one(text)?.at ?? null).toBeNull();
    }
  });
});

describe('what a message says', () => {
  it('finds the name, the phone, the money and the time', () => {
    expect(
      one(
        'Amna Tariq, House 5 St 12\n0300 1234567\nCOD Rs. 2,450/- before 2:30pm\n33.7012,73.0512',
      ),
    ).toEqual({
      at: { lat: 33.7012, lon: 73.0512 },
      text: 'Amna Tariq, House 5 St 12',
      phone: '03001234567',
      cash: 2450,
      until: 14 * 60 + 30,
      link: null,
    });
  });

  it.each([
    ['1500/- Omar', 1500],
    ['Omar 1,500 rupees', 1500],
    ['Omar cash: 900', 900],
    ['Omar ₨ 1200', 1200],
    ['Omar House 1500', 0],
    ['Omar, I-8, Rs 1,150', 1150],
    ['Omar, Scheme 3, Rs. 4000.00', 4000],
    ['Omar, Sector 12, 850 rs', 850],
  ])('money in %s', (text, cash) => {
    expect(one(text)?.cash).toBe(cash);
  });

  it.each([
    ['by 11am', 660],
    ['before 2', 840],
    ['till 12pm', 720],
    ['until 17:15', 1035],
    ['before 12am', 0],
    ['before 10', 600],
  ])('time in %s', (text, until) => {
    expect(one(`Omar ${text}`)?.until).toBe(until);
  });

  it('keeps an address without a place, to be put on the map by hand', () => {
    expect(one('Hina, House 7, Street 9, G-9/1, +92 321 7654321')).toMatchObject({
      at: null,
      text: 'Hina, House 7, Street 9, G-9/1',
      phone: '+923217654321',
    });
  });

  it('reads Urdu', () => {
    expect(one('آمنہ، مکان ۵ 0300-1234567 ₨900 33.7012,73.0512')).toMatchObject({
      text: 'آمنہ، مکان ۵',
      cash: 900,
    });
  });
});

describe('several messages', () => {
  it('divides them at empty lines, new messages, and places', () => {
    const list = 'Ali 33.70123,73.05123\nOmar 33.71123,73.06123\nEmma 33.72123,73.07123';
    const chat = `[12/30, 10:05] Shop: Ali\n33.70123,73.05123\n[12/30, 10:06] Shop: Omar\n33.71123,73.06123\n30/12/2026, 10:07 am - Shop: Emma\n33.72123,73.07123`;
    const apartFrom =
      'Ali\n33.70123,73.05123\n\nOmar\n33.71123,73.06123\n\n\nEmma\n33.72123,73.07123\n';
    const together = 'Ali\n33.70123,73.05123\nOmar\n33.71123,73.06123\nEmma\n33.72123,73.07123';
    for (const text of [list, chat, apartFrom, together]) {
      const found = readChat(text, HERE);
      expect(found.map((stop) => [stop.text, stop.at?.lat])).toEqual([
        ['Ali', 33.70123],
        ['Omar', 33.71123],
        ['Emma', 33.72123],
      ]);
    }
  });

  it('finds nothing in nothing', () => {
    expect(readChat(' \n\n', HERE)).toEqual([]);
  });
});
