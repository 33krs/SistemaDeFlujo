import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  use: {
    // A running stack with the demo seed, for example `docker compose up -d --build`.
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost',
    locale: 'es-CL',
    trace: 'retain-on-failure',
  },
});
