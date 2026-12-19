import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

export const MAX_HARD_DAILY_BUDGET_USD = 5;

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '::1', '[::1]', '0.0.0.0']);

function parseHttpUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function isLocalDevelopmentUrl(url: URL): boolean {
  const host = url.hostname.toLowerCase();
  return (
    LOCAL_HOSTNAMES.has(host) ||
    host.startsWith('127.') ||
    host.endsWith('.localhost') ||
    host.endsWith('.local')
  );
}

const httpUrlSchema = z
  .string()
  .trim()
  .refine((val) => parseHttpUrl(val) !== null, {
    message: 'Must be a valid http:// or https:// URL',
  });

const clientOriginSchema = z
  .string()
  .trim()
  .min(1, 'CLIENT_ORIGIN cannot be empty')
  .refine((val) => !val.split(',').some((o) => o.trim() === '*'), {
    message: 'CLIENT_ORIGIN cannot contain wildcard "*" when credentials are enabled',
  })
  .refine(
    (val) => {
      const origins = val
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean);
      return origins.length > 0 && origins.every((origin) => parseHttpUrl(origin) !== null);
    },
    {
      message: 'CLIENT_ORIGIN must contain valid comma-separated http:// or https:// origins',
    },
  );

const databaseUrlSchema = z
  .string()
  .trim()
  .min(1, 'DATABASE_URL cannot be empty')
  .refine(
    (val) => val.startsWith('postgresql://') || val.startsWith('postgres://'),
    'DATABASE_URL must be a valid PostgreSQL connection string (postgresql:// or postgres://)',
  );

const rawEnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().max(65535).default(4000),
    CLIENT_ORIGIN: clientOriginSchema.optional(),
    JSON_BODY_LIMIT: z.string().trim().min(1).default('1mb'),
    DATABASE_URL: databaseUrlSchema.optional(),
    LLM_PROVIDER: z.string().trim().toLowerCase().min(1).default('gemini'),
    LLM_API_KEY: z.string().trim().min(1).optional(),
    LLM_MODEL: z.string().trim().min(1).default('gemini-3.5-flash-lite'),
    LLM_TIMEOUT_MS: z.coerce.number().int().positive().max(60000).default(15000),
    AI_DAILY_BUDGET_USD: z.coerce
      .number()
      .finite()
      .positive()
      .max(
        MAX_HARD_DAILY_BUDGET_USD,
        `AI_DAILY_BUDGET_USD cannot exceed $${MAX_HARD_DAILY_BUDGET_USD}`,
      )
      .default(MAX_HARD_DAILY_BUDGET_USD),
    AI_MAX_INPUT_LENGTH: z.coerce.number().int().min(100).max(10000).default(2000),
    AI_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60000),
    AI_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(10),
    TRUST_PROXY: z
      .union([z.boolean(), z.string()])
      .optional()
      .transform((val): boolean | number => {
        if (val === undefined || val === false || val === 'false' || val === '0') {
          return false;
        }
        if (val === true || val === 'true') {
          return true;
        }
        const parsedHops = Number(val);
        return Number.isInteger(parsedHops) && parsedHops > 0 ? parsedHops : false;
      }),
    LEADS_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
    LEADS_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(5),
    EMAIL_PROVIDER: z.enum(['resend', 'none']).default('none'),
    EMAIL_API_KEY: z.string().trim().min(1).optional(),
    EMAIL_FROM_ADDRESS: z.string().trim().email().optional(),
    EMAIL_FROM_NAME: z.string().trim().min(1).max(80).default('Meterline'),
    EMAIL_TIMEOUT_MS: z.coerce.number().int().positive().max(30000).default(10000),
    EMAIL_RETRY_COOLDOWN_MS: z.coerce.number().int().min(0).max(86400000).default(900000),
    EMAIL_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(3),
    EMAIL_PENDING_GRACE_MS: z.coerce.number().int().min(0).max(300000).default(30000),
    APP_URL: httpUrlSchema.optional(),
    BACKEND_PUBLIC_URL: httpUrlSchema.optional(),
    PUBLIC_REPORT_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60000),
    PUBLIC_REPORT_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(60),
    PUBLIC_REPORT_DEFAULT_EXPIRES_DAYS: z.coerce.number().int().min(1).max(365).default(30),
    PUBLIC_REPORT_MAX_EXPIRES_DAYS: z.coerce.number().int().min(1).max(365).default(90),
    COST_ENGINE_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60000),
    COST_ENGINE_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(30),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production' && !data.DATABASE_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['DATABASE_URL'],
        message: 'DATABASE_URL is required in production mode',
      });
    }
    if (data.NODE_ENV === 'production') {
      if (!data.CLIENT_ORIGIN) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['CLIENT_ORIGIN'],
          message: 'CLIENT_ORIGIN is required in production mode',
        });
      } else {
        const origins = data.CLIENT_ORIGIN.split(',')
          .map((o) => o.trim())
          .filter(Boolean);
        for (const origin of origins) {
          const parsedOrigin = parseHttpUrl(origin);
          if (parsedOrigin && isLocalDevelopmentUrl(parsedOrigin)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['CLIENT_ORIGIN'],
              message: 'CLIENT_ORIGIN cannot contain localhost or loopback URLs in production mode',
            });
            break;
          }
        }
      }

      if (!data.APP_URL) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['APP_URL'],
          message: 'APP_URL is required in production mode',
        });
      } else {
        const parsedAppUrl = parseHttpUrl(data.APP_URL);
        if (parsedAppUrl && isLocalDevelopmentUrl(parsedAppUrl)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['APP_URL'],
            message: 'APP_URL cannot be a localhost or loopback URL in production mode',
          });
        }
      }

      if (!data.BACKEND_PUBLIC_URL) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['BACKEND_PUBLIC_URL'],
          message: 'BACKEND_PUBLIC_URL is required in production mode',
        });
      } else {
        const parsedBackendUrl = parseHttpUrl(data.BACKEND_PUBLIC_URL);
        if (parsedBackendUrl && isLocalDevelopmentUrl(parsedBackendUrl)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['BACKEND_PUBLIC_URL'],
            message: 'BACKEND_PUBLIC_URL cannot be a localhost or loopback URL in production mode',
          });
        }
      }
    }
    if (
      data.NODE_ENV === 'production' &&
      data.EMAIL_PROVIDER === 'resend' &&
      (!data.EMAIL_API_KEY || !data.EMAIL_FROM_ADDRESS)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['EMAIL_API_KEY'],
        message:
          'EMAIL_API_KEY and EMAIL_FROM_ADDRESS are required in production when EMAIL_PROVIDER=resend',
      });
    }
    if (data.PUBLIC_REPORT_DEFAULT_EXPIRES_DAYS > data.PUBLIC_REPORT_MAX_EXPIRES_DAYS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['PUBLIC_REPORT_DEFAULT_EXPIRES_DAYS'],
        message: 'PUBLIC_REPORT_DEFAULT_EXPIRES_DAYS cannot exceed PUBLIC_REPORT_MAX_EXPIRES_DAYS',
      });
    }
  });

export interface BackendEnv {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  CLIENT_ORIGIN: string;
  clientOrigins: string[];
  JSON_BODY_LIMIT: string;
  DATABASE_URL?: string;
  LLM_PROVIDER: string;
  LLM_API_KEY?: string;
  LLM_MODEL: string;
  LLM_TIMEOUT_MS: number;
  AI_DAILY_BUDGET_USD: number;
  AI_MAX_INPUT_LENGTH: number;
  AI_RATE_LIMIT_WINDOW_MS: number;
  AI_RATE_LIMIT_MAX_REQUESTS: number;
  TRUST_PROXY: boolean | number;
  LEADS_RATE_LIMIT_WINDOW_MS: number;
  LEADS_RATE_LIMIT_MAX_REQUESTS: number;
  EMAIL_PROVIDER: 'resend' | 'none';
  EMAIL_API_KEY?: string;
  EMAIL_FROM_ADDRESS?: string;
  EMAIL_FROM_NAME: string;
  EMAIL_TIMEOUT_MS: number;
  EMAIL_RETRY_COOLDOWN_MS: number;
  EMAIL_MAX_ATTEMPTS: number;
  EMAIL_PENDING_GRACE_MS: number;
  APP_URL: string;
  BACKEND_PUBLIC_URL: string;
  PUBLIC_REPORT_RATE_LIMIT_WINDOW_MS: number;
  PUBLIC_REPORT_RATE_LIMIT_MAX_REQUESTS: number;
  PUBLIC_REPORT_DEFAULT_EXPIRES_DAYS: number;
  PUBLIC_REPORT_MAX_EXPIRES_DAYS: number;
  COST_ENGINE_RATE_LIMIT_WINDOW_MS: number;
  COST_ENGINE_RATE_LIMIT_MAX_REQUESTS: number;
}

export function parseEnv(rawEnv: Record<string, string | undefined>): BackendEnv {
  const normalizedInput: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(rawEnv)) {
    normalizedInput[key] = value?.trim() ? value : undefined;
  }

  const parsed = rawEnvSchema.safeParse(normalizedInput);

  if (!parsed.success) {
    const details = parsed.error.flatten().fieldErrors;
    throw new Error(`Invalid backend environment variables: ${JSON.stringify(details)}`);
  }

  const resolvedOrigin = parsed.data.CLIENT_ORIGIN ?? 'http://localhost:5173';
  const resolvedAppUrl = parsed.data.APP_URL ?? 'http://localhost:5173';
  const resolvedBackendPublicUrl = parsed.data.BACKEND_PUBLIC_URL ?? 'http://localhost:4000';
  const clientOrigins = resolvedOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    ...parsed.data,
    CLIENT_ORIGIN: resolvedOrigin,
    APP_URL: resolvedAppUrl,
    BACKEND_PUBLIC_URL: resolvedBackendPublicUrl,
    clientOrigins: clientOrigins.length > 0 ? clientOrigins : ['http://localhost:5173'],
  };
}

let cachedEnv: BackendEnv;
try {
  cachedEnv = parseEnv(process.env);
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Invalid backend environment variables');
  process.exit(1);
}

export const env: BackendEnv = cachedEnv;
