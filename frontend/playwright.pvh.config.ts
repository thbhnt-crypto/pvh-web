import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.PVH_BASE_URL || 'http://127.0.0.1:5373';

export default defineConfig({
  testDir: './e2e',
  testMatch: ['pvh-journey.spec.ts', 'pvh-m3.spec.ts', 'pvh-m4.spec.ts', 'pvh-full.spec.ts'],
  timeout: 120000,
  expect: {
    timeout: 15000,
  },
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL,
    channel: 'msedge',
    trace: 'retain-on-failure',
    video: process.env.PVH_RECORD_VIDEO === '1' ? 'on' : 'off',
    headless: true,
    launchOptions: { args: ['--disable-gpu'] },
  },
  projects: [
    {
      name: 'msedge-desktop',
      use: {
        ...devices['Desktop Edge'],
        channel: 'msedge',
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
});
