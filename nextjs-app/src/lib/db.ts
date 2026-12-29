import { Pool, QueryResult, QueryResultRow } from 'pg';

declare global {
  // eslint-disable-next-line no-var
  var __salbeauPgPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __salbeauPgPoolErrorAttached: boolean | undefined;
}

const connectionString =
  process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/salbeau_db';

export const pool: Pool =
  global.__salbeauPgPool ||
  new Pool({
    connectionString,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });

if (!global.__salbeauPgPoolErrorAttached) {
  pool.on('error', (err) => {
    console.error('[PostgreSQL Pool] Unexpected idle client error (non-fatal):', err.message);
  });
  global.__salbeauPgPoolErrorAttached = true;
}

if (process.env.NODE_ENV !== 'production') {
  global.__salbeauPgPool = pool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  return pool.query<T>(text, params);
}

export async function withTransaction<T>(fn: (client: import('pg').PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
