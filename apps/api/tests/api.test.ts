import { readTown } from '@rider/route';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.ts';

const ROADS = {
  elements: [
    { type: 'way', id: 1, nodes: [1, 2], tags: { highway: 'primary', name: 'Canal Road' } },
    { type: 'node', id: 1, lat: 33.6, lon: 73.05 },
    { type: 'node', id: 2, lat: 33.61, lon: 73.05 },
  ],
};
const start = (get: (url: string, init: RequestInit) => Promise<Response>, max = 100) => {
  const asked = vi.fn(get);
  const app = createApp({
    requestsPerMinute: max,
    mapServer: 'https://maps.test/ask',
    get: ((url: URL | string, init: RequestInit) => asked(String(url), init)) as typeof fetch,
  });
  return { app, asked };
};
const to = (location: string) => new Response(null, { status: 302, headers: { location } });
const open = async (links: string[], get: Parameters<typeof start>[0]) => {
  const { app, asked } = start(get);
  const answer = await (await app).inject({
    method: 'POST',
    url: '/api/places',
    payload: { links },
  });
  return { places: answer.json().places, asked: asked.mock.calls.map(([url]) => url) };
};

describe('the roads of a town', () => {
  it('come as a small file that the network may keep', async () => {
    const { app, asked } = start(async () => Response.json(ROADS));
    const answer = await (await app).inject('/api/towns/33.65/73.06/7');
    expect(answer.statusCode).toBe(200);
    expect(answer.headers['cache-control']).toContain('s-maxage=2592000');
    const town = readTown(new Uint8Array(answer.rawPayload));
    expect(town.names).toEqual(['', 'Canal Road']);
    const question = String(asked.mock.calls[0]?.[1].body);
    expect(decodeURIComponent(question)).toContain('around:7000,33.6500,73.0600');
  });

  it.each([
    ['too exact', '/api/towns/33.6512/73.06/7'],
    ['too large', '/api/towns/33.65/73.06/900'],
    ['no number', '/api/towns/33.65/abc/7'],
    ['not on earth', '/api/towns/99.00/73.06/7'],
  ])('are not asked for if the place is %s', async (_, url) => {
    const { app, asked } = start(async () => Response.json(ROADS));
    expect((await (await app).inject(url)).statusCode).toBe(400);
    expect(asked).not.toHaveBeenCalled();
  });

  it.each([
    ['busy', async () => new Response('', { status: 429 })],
    ['not reached', async () => Promise.reject(new Error('no net'))],
    ['stopped in the middle', async () => Response.json({ ...ROADS, remark: 'timed out' })],
    ['confused', async () => new Response('<html>')],
  ])('are not there while the map server is %s, and nobody keeps that', async (_, get) => {
    const answer = await (await start(get).app).inject('/api/towns/33.65/73.06/7');
    expect(answer.statusCode).toBe(503);
    expect(answer.json().error.message).toBe('The map server is busy. Try again in a minute.');
    expect(answer.headers['cache-control']).toBeUndefined();
  });

  it('do not exist in the sea', async () => {
    const { app } = start(async () => Response.json({ elements: [] }));
    expect((await (await app).inject('/api/towns/0.00/0.00/7')).statusCode).toBe(404);
  });
});

describe('short links', () => {
  const PLACE = { lat: 33.7012, lon: 73.0512 };

  it('are followed to the numbers in the address', async () => {
    const { places, asked } = await open(['https://maps.app.goo.gl/abc'], async (url) =>
      to(url.includes('abc') ? 'https://maps.google.com/maps/xyz' : '/maps?q=33.7012,73.0512'),
    );
    expect(places).toEqual([PLACE]);
    expect(asked).toEqual(['https://maps.app.goo.gl/abc', 'https://maps.google.com/maps/xyz']);
  });

  it('are found inside of a question about cookies', async () => {
    const inside = encodeURIComponent('https://www.google.com/maps/place/x/@33.7012,73.0512,17z');
    const { places } = await open(['https://goo.gl/maps/abc'], async () =>
      to(`https://consent.google.com/m?continue=${inside}`),
    );
    expect(places).toEqual([PLACE]);
  });

  it.each([
    'http://maps.app.goo.gl/abc',
    'https://maps.app.goo.gl.evil.com/abc',
    'https://maps.app.goo.gl@10.0.0.1/abc',
    'https://maps.app.goo.gl:8080/abc',
    'https://localhost/abc',
    'file:///etc/passwd',
    'nothing',
  ])('to other places are never opened: %s', async (link) => {
    const { places, asked } = await open([link], async () => to('/?q=33.7012,73.0512'));
    expect(places).toEqual([null]);
    expect(asked).toEqual([]);
  });

  it('do not lead away from the maps, and not in circles', async () => {
    const away = await open(['https://maps.app.goo.gl/a'], async () =>
      to('https://10.0.0.1/secret'),
    );
    expect(away).toEqual({ places: [null], asked: ['https://maps.app.goo.gl/a'] });
    const round = await open(['https://maps.app.goo.gl/a'], async () => to('/a'));
    expect(round.asked).toHaveLength(5);
    const broken = await open(['https://maps.app.goo.gl/a'], () => Promise.reject(new Error('x')));
    expect(broken.places).toEqual([null]);
  });

  it('keep their order, and not more than 40 come at once', async () => {
    const { places } = await open(
      ['https://maps.app.goo.gl/a', 'bad', 'https://maps.app.goo.gl/b'],
      async (url) => to(`/?q=${url.endsWith('a') ? '1.1234' : '2.1234'},5.1234`),
    );
    expect(places.map((one: { lat: number } | null) => one?.lat)).toEqual([
      1.1234,
      undefined,
      2.1234,
    ]);
    const { app } = start(async () => to('/'));
    const payload = { links: Array(41).fill('x') };
    const answer = await (await app).inject({ method: 'POST', url: '/api/places', payload });
    expect(answer.statusCode).toBe(400);
  });
});

it('does not answer without end', async () => {
  const app = await start(async () => Response.json(ROADS), 2).app;
  const codes = [];
  for (let i = 0; i < 3; i++) codes.push((await app.inject('/api/health')).statusCode);
  expect(codes).toEqual([200, 200, 429]);
});
