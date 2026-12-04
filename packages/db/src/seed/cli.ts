import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createDb } from '../client';
import { seedSystemCategories } from './system-categories';

/**
 * Loads `DATABASE_URL` (and any unset variables) from `packages/db/.env` when running locally
 * without requiring an external `dotenv` dependency. Existing `process.env` values always win.
 */
function loadLocalEnvIfNeeded(): void {
  if (process.env.DATABASE_URL) return;

  const candidatePaths = [resolve(process.cwd(), '.env'), resolve(__dirname, '../../.env')];
  const envPath = candidatePaths.find(p => existsSync(p));
  if (!envPath) return;

  const content = readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const eqIndex = line.indexOf('=');
    if (eqIndex === -1) continue;

    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    process.env[key] ??= value;
  }
}

async function main(): Promise<void> {
  loadLocalEnvIfNeeded();

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      'DATABASE_URL is not set. Run "pnpm env:copy" (or "pnpm setup") or set DATABASE_URL in packages/db/.env.',
    );
  }

  const { db, pool } = createDb(databaseUrl);

  try {
    const result = await seedSystemCategories(db);
    console.log(
      `System transaction categories seeded: ${String(result.inserted)} inserted, ${String(result.updated)} updated, ${String(result.unchanged)} unchanged (${String(result.total)} total).`,
    );
  } finally {
    await pool.end();
  }
}

function formatSeedError(err: unknown): string {
  let message: string;
  if (err instanceof AggregateError && err.errors.length > 0) {
    const details = err.errors
      .map((sub: unknown) => (sub instanceof Error ? sub.message : String(sub)))
      .filter(Boolean)
      .join('; ');
    message = details || err.message || 'AggregateError';
  } else if (err instanceof Error) {
    message = err.message || err.name;
  } else {
    message = String(err);
  }

  if (message.includes('ECONNREFUSED')) {
    return `${message} — is PostgreSQL running? Run "pnpm infra:start" or "pnpm setup".`;
  }
  return message;
}

main().catch((err: unknown) => {
  console.error(`Database seed failed: ${formatSeedError(err)}`);
  process.exit(1);
});
