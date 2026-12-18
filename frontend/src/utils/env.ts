interface FrontendEnv {
  apiBaseUrl: string;
}

function normalizeBaseUrl(rawUrl: string | undefined): string {
  const trimmed = rawUrl?.trim();
  if (!trimmed) {
    return '/api';
  }
  return trimmed.replace(/\/+$/, '');
}

export const env: FrontendEnv = {
  apiBaseUrl: normalizeBaseUrl(import.meta.env.VITE_API_BASE_URL),
};
