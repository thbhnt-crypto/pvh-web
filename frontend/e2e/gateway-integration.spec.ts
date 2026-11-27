import { test, expect } from '@playwright/test';

/**
 * Real Docker Gateway Integration Smoke Suite
 *
 * NOTE: This suite is designed to execute against the live integrated Docker environment
 * (Nginx reverse-proxy on http://127.0.0.1:8088 or configured GATEWAY_URL) once Docker Compose is running.
 * It DOES NOT mock or intercept any network traffic.
 * It fails immediately and clearly if GATEWAY_URL is not set or if the gateway is offline.
 */

const gatewayUrl = process.env.GATEWAY_URL;
if (!gatewayUrl) {
  throw new Error(
    'GATEWAY_URL environment variable is required for live integration tests.\n' +
    'Example: GATEWAY_URL=http://127.0.0.1:8088 npm run test:integration:gateway'
  );
}

test.describe('Live Gateway Integration Smoke Suite (Unmocked - Real Backend & Nginx)', () => {
  test.beforeAll(async ({ request }) => {
    // Health check verifying gateway reachability before proceeding
    try {
      const ping = await request.get(`${gatewayUrl}/`, { timeout: 3000 });
      if (!ping.ok()) {
        throw new Error(`Gateway returned unexpected HTTP status: ${ping.status()}`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(
        `LIVE GATEWAY UNAVAILABLE at ${gatewayUrl} (${msg}). ` +
        `Ensure Docker Compose is running with Worker A backend and Nginx before executing integration tests.`
      );
    }
  });

  test('live gateway serves HTML homepage and SPA deep links matching index.html', async ({ request }) => {
    // 1. Homepage
    const homeRes = await request.get(`${gatewayUrl}/`);
    expect(homeRes.status()).toBe(200);
    const homeContentType = homeRes.headers()['content-type'] || '';
    expect(homeContentType).toContain('text/html');
    const homeHtml = await homeRes.text();
    expect(homeHtml).toContain('<!doctype html>');
    expect(homeHtml).toContain('TRƯỜNG THPT PHAN VĂN HỚN');

    // 2. SPA Deep link
    const deepRes = await request.get(`${gatewayUrl}/dich-vu-cong`);
    expect(deepRes.status()).toBe(200);
    const deepContentType = deepRes.headers()['content-type'] || '';
    expect(deepContentType).toContain('text/html');
  });

  test('live gateway routes /actuator/health to Java Spring Boot and asserts UP status', async ({ request }) => {
    const healthRes = await request.get(`${gatewayUrl}/actuator/health`);
    expect(healthRes.status()).toBe(200);

    const contentType = healthRes.headers()['content-type'] || '';
    expect(contentType).toContain('application/json');

    const json = (await healthRes.json()) as { status?: string };
    // Strict acceptance: status must be UP; degraded or unknown states must fail
    expect(json.status).toBe('UP');
  });

  test('live gateway routes /api/v1 to Java and rejects unauthorized access without falling into SPA', async ({ request }) => {
    // Anonymous request to protected admin endpoint
    const res = await request.get(`${gatewayUrl}/api/v1/admin/users`);

    // Must be rejected with HTTP 401 Unauthorized or HTTP 403 Forbidden by backend security
    expect([401, 403]).toContain(res.status());

    const contentType = res.headers()['content-type'] || '';
    const isJson = contentType.includes('application/json') || contentType.includes('application/problem+json');
    expect(isJson).toBe(true);
  });

  test('asserts /api/v1 never falls back to SPA 200 index.html on missing API endpoints', async ({ request }) => {
    const res = await request.get(`${gatewayUrl}/api/v1/nonexistent-route-check-404`);

    // Must NOT return 200 with text/html
    expect(res.status()).not.toBe(200);

    const contentType = res.headers()['content-type'] || '';
    expect(contentType).not.toContain('text/html');
  });
});
