import { defineConfig } from '@playwright/test';

const gatewayUrl = process.env.GATEWAY_URL;
if (!gatewayUrl) {
  throw new Error(
    'GATEWAY_URL environment variable is required for live integration tests.\n' +
    'Example: GATEWAY_URL=http://127.0.0.1:8088 npm run test:integration:gateway'
  );
}

export default defineConfig({
  testDir: './e2e',
  testMatch: 'gateway-integration.spec.ts',
  timeout: 15000,
  expect: {
    timeout: 5000,
  },
  fullyParallel: false,
  reporter: [['list']],
  use: {
    baseURL: gatewayUrl,
    trace: 'on-first-retry',
    headless: true,
  },
  // No webServer: targets live running Docker Compose gateway
});
