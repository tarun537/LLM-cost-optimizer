import { describe, expect, it } from 'vitest';
import { parseEnv } from '../src/config/env';

describe('Backend environment validation', () => {
  it('applies safe defaults in development and test modes', () => {
    const parsed = parseEnv({
      NODE_ENV: 'test',
    });

    expect(parsed.NODE_ENV).toBe('test');
    expect(parsed.PORT).toBe(4000);
    expect(parsed.CLIENT_ORIGIN).toBe('http://localhost:5173');
    expect(parsed.clientOrigins).toEqual(['http://localhost:5173']);
    expect(parsed.APP_URL).toBe('http://localhost:5173');
    expect(parsed.BACKEND_PUBLIC_URL).toBe('http://localhost:4000');
    expect(parsed.JSON_BODY_LIMIT).toBe('1mb');
    expect(parsed.DATABASE_URL).toBeUndefined();
  });

  it('parses comma-separated CLIENT_ORIGIN values', () => {
    const parsed = parseEnv({
      NODE_ENV: 'development',
      CLIENT_ORIGIN: 'http://localhost:5173, https://app.example.com',
    });

    expect(parsed.clientOrigins).toEqual(['http://localhost:5173', 'https://app.example.com']);
  });

  it('rejects invalid PORT numbers', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'test',
        PORT: 'not-a-number',
      }),
    ).toThrow(/Invalid backend environment variables/);
  });

  it('rejects non-PostgreSQL DATABASE_URL values', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'development',
        DATABASE_URL: 'mysql://user:pass@localhost:3306/db',
      }),
    ).toThrow(/Invalid backend environment variables/);
  });

  it('requires DATABASE_URL and non-local public URLs in production mode', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
      }),
    ).toThrow(/Invalid backend environment variables/);

    const prod = parseEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@db.example.com:5432/meterline',
      CLIENT_ORIGIN: 'https://meterline.example.com, https://www.meterline.example.com',
      APP_URL: 'https://meterline.example.com',
      BACKEND_PUBLIC_URL: 'https://api.meterline.example.com',
    });
    expect(prod.DATABASE_URL).toContain('postgresql://');
    expect(prod.clientOrigins).toEqual([
      'https://meterline.example.com',
      'https://www.meterline.example.com',
    ]);
    expect(prod.APP_URL).toBe('https://meterline.example.com');
    expect(prod.BACKEND_PUBLIC_URL).toBe('https://api.meterline.example.com');
  });

  it('rejects missing or localhost URLs in production while preserving development defaults', () => {
    const devDefaults = parseEnv({ NODE_ENV: 'development' });
    expect(devDefaults.CLIENT_ORIGIN).toBe('http://localhost:5173');
    expect(devDefaults.APP_URL).toBe('http://localhost:5173');
    expect(devDefaults.BACKEND_PUBLIC_URL).toBe('http://localhost:4000');

    const validProdBase = {
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@db.example.com:5432/meterline',
      CLIENT_ORIGIN: 'https://meterline.example.com',
      APP_URL: 'https://meterline.example.com',
      BACKEND_PUBLIC_URL: 'https://api.meterline.example.com',
    };

    // Missing production URLs
    expect(() => parseEnv({ ...validProdBase, CLIENT_ORIGIN: undefined })).toThrow(/CLIENT_ORIGIN/);
    expect(() => parseEnv({ ...validProdBase, APP_URL: undefined })).toThrow(/APP_URL/);
    expect(() => parseEnv({ ...validProdBase, BACKEND_PUBLIC_URL: undefined })).toThrow(
      /BACKEND_PUBLIC_URL/,
    );

    // Localhost / loopback / .local URLs in production
    expect(() => parseEnv({ ...validProdBase, CLIENT_ORIGIN: 'http://localhost:5173' })).toThrow(
      /CLIENT_ORIGIN/,
    );
    expect(() =>
      parseEnv({
        ...validProdBase,
        CLIENT_ORIGIN: 'https://meterline.example.com, http://127.0.0.1:5173',
      }),
    ).toThrow(/CLIENT_ORIGIN/);
    expect(() => parseEnv({ ...validProdBase, APP_URL: 'http://127.0.0.1:5173' })).toThrow(
      /APP_URL/,
    );
    expect(() => parseEnv({ ...validProdBase, APP_URL: 'http://[::1]:5173' })).toThrow(/APP_URL/);
    expect(() =>
      parseEnv({ ...validProdBase, BACKEND_PUBLIC_URL: 'http://localhost:4000' }),
    ).toThrow(/BACKEND_PUBLIC_URL/);
    expect(() =>
      parseEnv({ ...validProdBase, BACKEND_PUBLIC_URL: 'http://meterline.local:4000' }),
    ).toThrow(/BACKEND_PUBLIC_URL/);

    // Invalid URL format
    expect(() => parseEnv({ ...validProdBase, APP_URL: 'not-a-url' })).toThrow(/APP_URL/);
    expect(() => parseEnv({ ...validProdBase, CLIENT_ORIGIN: 'not-an-origin' })).toThrow(
      /CLIENT_ORIGIN/,
    );
  });

  it('validates Phase 4 AI configuration defaults and enforces the $5 daily budget cap', () => {
    const defaults = parseEnv({ NODE_ENV: 'test' });
    expect(defaults.LLM_PROVIDER).toBe('gemini');
    expect(defaults.LLM_MODEL).toBe('gemini-3.5-flash-lite');
    expect(defaults.LLM_API_KEY).toBeUndefined();
    expect(defaults.AI_DAILY_BUDGET_USD).toBe(5);
    expect(defaults.AI_MAX_INPUT_LENGTH).toBe(2000);

    expect(() =>
      parseEnv({
        NODE_ENV: 'test',
        AI_DAILY_BUDGET_USD: '10',
      }),
    ).toThrow(/Invalid backend environment variables/);

    const openaiProvider = parseEnv({
      NODE_ENV: 'test',
      LLM_PROVIDER: 'openai',
      LLM_MODEL: 'gpt-4o-mini',
    });
    expect(openaiProvider.LLM_PROVIDER).toBe('openai');
    expect(openaiProvider.LLM_MODEL).toBe('gpt-4o-mini');
  });
});
