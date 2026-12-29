import { defineConfig, devices } from '@playwright/test';

const [PORT, API_PORT, MAP_PORT] = [4316, 4317, 4318];
const API_URL = `http://127.0.0.1:${API_PORT}`;
const MAP_SERVER = `http://127.0.0.1:${MAP_PORT}`;

const use = { channel: 'chrome' };

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 4,
  timeout: 60_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    contextOptions: { reducedMotion: 'reduce' },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], ...use } },
    { name: 'phone', use: { ...devices['Pixel 7'], ...use } },
  ],
  webServer: [
    {
      command: 'node tests/e2e/map-server.ts',
      env: { MAP_PORT: String(MAP_PORT) },
      url: MAP_SERVER,
    },
    {
      command: 'npm start -w apps/api',
      cwd: '../..',
      env: { PORT: String(API_PORT), REQUESTS_PER_MINUTE: '1000', MAP_SERVER },
      url: `${API_URL}/api/health`,
      gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
    },
    {
      command: `npm run preview -- --port ${PORT} --strictPort`,
      env: { API_URL },
      url: `http://localhost:${PORT}`,
    },
  ],
});
