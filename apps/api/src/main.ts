import { createApp } from './app.ts';
import { config } from './config.ts';

const { requestsPerMinute, mapServer } = config;
const app = await createApp({ requestsPerMinute, mapServer, logger: true });
await app.listen({ port: config.port, host: config.host });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    await app.close();
    process.exit(0);
  });
}
