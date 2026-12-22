import { Pool, type QueryResult, type QueryResultRow } from 'pg';

/**
 * Shared PostgreSQL pool for the MVP.
 * Works on Node runtime routes (Vercel serverless, local dev).
 * In serverless, reuse the pool across invocations via a global singleton.
 */
const globalForDb = globalThis as unknown as { __pgPool?: Pool };

function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set');
  }
  return new Pool({
    connectionString,
    // Supabase pooler/pgbouncer requires SSL; harmless locally.
    ssl: process.env.NODE_ENV === 'production' || /supabase|neon|render|railway/i.test(connectionString)
      ? { rejectUnauthorized: false }
      : undefined,
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  });
}

export function db(): Pool {
  if (!globalForDb.__pgPool) globalForDb.__pgPool = createPool();
  return globalForDb.__pgPool;
}

/** Run a query and return the rows as plain objects. */
export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<T[]> {
  const res: QueryResult<T> = await db().query(text, params as never);
  return res.rows;
}

/** Run a query and return its row count (for mutations). */
export async function exec(text: string, params?: unknown[]): Promise<number> {
  const res = await db().query(text, params as never);
  return res.rowCount ?? 0;
}
