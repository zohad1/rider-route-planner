import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';
import { openLink } from './links.ts';
import { fetchTown } from './towns.ts';

interface Options {
  requestsPerMinute: number;
  mapServer: string;
  logger?: boolean;
  /** Takes the address of a visitor from the header that the proxy sets. */
  isBehindProxy?: boolean;
  /** Tests bring their own. */
  get?: typeof fetch;
}

/** Links in one request. */
const MOST = 40;
const MONTH = 30 * 24 * 3600;
/** Two digits are a kilometre. So neighbours get the same file, and nobody says where they live. */
const ROUND = '^-?\\d{1,3}\\.\\d{2}$';

export async function createApp(options: Options): Promise<FastifyInstance> {
  const { requestsPerMinute, mapServer, logger = false, isBehindProxy = false } = options;
  const { get = fetch } = options;
  const app = Fastify({
    trustProxy: isBehindProxy,
    // The places in the addresses are not written down, and neither is who asked.
    logger: logger
      ? { serializers: { req: ({ method, routeOptions }) => ({ method, url: routeOptions?.url }) } }
      : false,
    bodyLimit: 16_384,
    // Wrong fields are refused, not silently dropped.
    ajv: { customOptions: { removeAdditional: false, coerceTypes: false } },
  });
  await app.register(rateLimit, { max: requestsPerMinute, timeWindow: '1 minute' });

  app.setErrorHandler((error: Error & { statusCode?: number }, request, reply) => {
    const status = error.statusCode ?? 500;
    if (status >= 500) request.log.error(error);
    const message = status === 500 ? 'The server is not available.' : error.message;
    return reply.code(status).send({ error: { message } });
  });
  const refuse = (status: number, message: string) =>
    Object.assign(new Error(message), { statusCode: status });

  app.get('/api/health', async () => ({ status: 'ok' }));

  /** The roads around a place, as a file. */
  app.get<{ Params: { lat: string; lon: string; km: string } }>(
    '/api/towns/:lat/:lon/:km',
    {
      schema: {
        params: {
          type: 'object',
          properties: {
            lat: { type: 'string', pattern: ROUND },
            lon: { type: 'string', pattern: ROUND },
            km: { type: 'string', enum: ['4', '7', '10', '15'] },
          },
        },
      },
    },
    async ({ params, log }, reply) => {
      const middle = { lat: Number(params.lat), lon: Number(params.lon) };
      if (Math.abs(middle.lat) > 80 || Math.abs(middle.lon) > 180)
        throw refuse(400, 'There is no such place.');
      const file = await fetchTown(middle, Number(params.km), mapServer, get).catch((error) => {
        log.warn({ reason: error.message }, 'no roads');
        throw refuse(503, 'The map server is busy. Try again in a minute.');
      });
      if (!file) throw refuse(404, 'There are no roads on the map there.');
      // Roads change slowly. The network keeps the file, so the map server is asked only once.
      reply.header('cache-control', `public, max-age=3600, s-maxage=${MONTH}`);
      return reply.type('application/octet-stream').send(Buffer.from(file));
    },
  );

  /** Opens short links, which a browser is not allowed to do itself. */
  app.post<{ Body: { links: string[] } }>(
    '/api/places',
    {
      schema: {
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['links'],
          properties: {
            links: {
              type: 'array',
              minItems: 1,
              maxItems: MOST,
              items: { type: 'string', maxLength: 300 },
            },
          },
        },
      },
    },
    async ({ body }) => ({
      places: await Promise.all(body.links.map((link) => openLink(link, get))),
    }),
  );

  return app;
}
