import { useCallback, useEffect, useState } from 'react';
import { fetchApiHealth } from '@/services/healthService';
import type { ApiConnectionStatus, HealthResponse } from '@/types/api';

interface UseApiHealthResult {
  status: ApiConnectionStatus;
  health: HealthResponse | null;
  errorMessage: string | null;
  refresh: () => Promise<void>;
}

export function useApiHealth(): UseApiHealthResult {
  const [status, setStatus] = useState<ApiConnectionStatus>('loading');
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const checkHealth = useCallback(async () => {
    setStatus('loading');
    setErrorMessage(null);

    try {
      const data = await fetchApiHealth();
      if (data.success) {
        setHealth(data);
        setStatus('connected');
      } else {
        setHealth(null);
        setStatus('unavailable');
        setErrorMessage('API returned an unexpected health response.');
      }
    } catch (err) {
      setHealth(null);
      setStatus('unavailable');
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to reach the backend health endpoint.',
      );
    }
  }, []);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  return {
    status,
    health,
    errorMessage,
    refresh: checkHealth,
  };
}
