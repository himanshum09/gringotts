import { z } from 'zod';

export const DEFAULT_DEV_SESSION_SECRET = 'fin-folio-dev-only-session-secret-change-me';

export const envSchema = z
  .object({
    // App
    NODE_ENV: z.enum(['development', 'test', 'production']),
    PORT: z.coerce.number().default(3000),
    LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
    CORS_ORIGIN: z.string().default('http://localhost:5173'),

    // Database
    DATABASE_URL: z.url(),

    // Auth / Sessions
    SESSION_COOKIE_NAME: z.string().min(1).default('fin_folio_sid'),
    SESSION_SECRET: z.string().min(32).optional(),
    SESSION_ABSOLUTE_EXPIRY_MINUTES: z.coerce
      .number()
      .int()
      .positive()
      .default(60 * 24 * 7),
    SESSION_INACTIVITY_TIMEOUT_MINUTES: z.coerce
      .number()
      .int()
      .positive()
      .default(60 * 24),

    // AI Assistant (Google Gemini — optional; /api/assistant/chat returns 503 if unset)
    GEMINI_API_KEY: z.preprocess(
      val => (typeof val === 'string' && val.trim() === '' ? undefined : val),
      z.string().trim().min(1).optional(),
    ),
    GEMINI_MODEL: z.preprocess(
      val => (typeof val === 'string' && val.trim() === '' ? undefined : val),
      z.string().trim().min(1).default('gemini-3.5-flash-lite'),
    ),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production' && !env.SESSION_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['SESSION_SECRET'],
        message: 'SESSION_SECRET is required in production (at least 32 characters)',
      });
    }
  });
