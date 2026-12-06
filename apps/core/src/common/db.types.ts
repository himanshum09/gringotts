import type { Db } from '@fin-folio/db';

/**
 * A Drizzle transaction handle obtained inside `db.transaction(async (tx) => ...)`.
 */
export type DbTransaction = Parameters<Parameters<Db['transaction']>[0]>[0];

/**
 * Either the root Drizzle client (`Db`) or an active transaction (`DbTransaction`).
 * Repositories accept an optional `executor` so callers can compose multiple
 * repository methods inside a single atomic DB transaction.
 */
export type DbExecutor = Db | DbTransaction;
