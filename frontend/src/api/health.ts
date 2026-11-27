import type { HealthResponse } from '../types/api';

/**
 * Actuator Health Service querying standard Spring Boot status at /actuator/health
 */
export async function getActuatorHealth(): Promise<HealthResponse> {
  try {
    const res = await fetch('/actuator/health', {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
    });

    if (!res.ok) {
      return { status: 'DOWN' };
    }

    const data = await res.json();
    return data as HealthResponse;
  } catch {
    return { status: 'DOWN' };
  }
}
