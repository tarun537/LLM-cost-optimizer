export interface HealthResponse {
  success: boolean;
  message: string;
  timestamp: string;
}

export type ApiConnectionStatus = 'loading' | 'connected' | 'unavailable';
