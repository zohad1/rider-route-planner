import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from '../apps/api/src/app.ts';
import { config } from '../apps/api/src/config.ts';

/**
 * The same server as `apps/api`, as one function on Vercel.
 *
 * Vercel compiles each file to JavaScript, but a package of this repository still points to its
 * TypeScript. So everything that runs here is imported by its path, not by the name of the package.
 */
const { requestsPerMinute, mapServer } = config;
const app = await createApp({ requestsPerMinute, mapServer, logger: true, isBehindProxy: true });
await app.ready();

export default (request: IncomingMessage, response: ServerResponse) => {
  app.server.emit('request', request, response);
};
