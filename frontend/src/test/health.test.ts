import { describe, it, expect, vi, afterEach } from 'vitest';
import { getActuatorHealth } from '../api/health';

describe('Actuator Health Contract', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('correctly maps UP status from standard Spring Actuator endpoint', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        status: 'UP',
        components: {
          db: { status: 'UP', details: { database: 'PostgreSQL' } },
          diskSpace: { status: 'UP' },
        },
      }),
    });

    const res = await getActuatorHealth();
    expect(res.status).toBe('UP');
    expect(res.components?.db?.status).toBe('UP');
  });

  it('returns DOWN status when actuator endpoint is unreachable', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('Connection refused'));

    const res = await getActuatorHealth();
    expect(res.status).toBe('DOWN');
  });
});
