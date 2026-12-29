export const config = {
  port: Number(process.env.PORT ?? 3004),
  host: process.env.HOST ?? '127.0.0.1',
  /** Requests a minute from one address. A day of deliveries needs about three. */
  requestsPerMinute: Number(process.env.REQUESTS_PER_MINUTE ?? 30),
  /** A server that answers questions about OpenStreetMap. */
  mapServer: process.env.MAP_SERVER ?? 'https://overpass-api.de/api/interpreter',
};
