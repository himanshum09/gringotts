import { DEFAULT_DEV_SESSION_SECRET, envSchema } from './env.schema';

export default () => {
  const env = envSchema.parse(process.env);

  return {
    app: {
      env: env.NODE_ENV,
      port: env.PORT,
      logLevel: env.LOG_LEVEL,
      corsOrigins: env.CORS_ORIGIN.split(',')
        .map(origin => origin.trim())
        .filter(Boolean),
    },
    database: {
      url: env.DATABASE_URL,
    },
    auth: {
      sessionCookieName: env.SESSION_COOKIE_NAME,
      sessionSecret: env.SESSION_SECRET ?? DEFAULT_DEV_SESSION_SECRET,
      absoluteExpiryMinutes: env.SESSION_ABSOLUTE_EXPIRY_MINUTES,
      inactivityTimeoutMinutes: env.SESSION_INACTIVITY_TIMEOUT_MINUTES,
    },
    ai: {
      geminiApiKey: env.GEMINI_API_KEY,
      geminiModel: env.GEMINI_MODEL,
    },
  };
};
