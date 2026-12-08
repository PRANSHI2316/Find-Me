import pg from 'pg';
import { env } from './env.js';

const { Pool } = pg;

const needsSsl =
  Boolean(env.databaseUrl) &&
  (env.databaseUrl.includes('sslmode=require') ||
    env.databaseUrl.includes('render.com') ||
    env.databaseUrl.includes('supabase.'));

export const pool = new Pool({
  connectionString: env.databaseUrl,
  ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err);
});

export async function query(text, params = []) {
  return pool.query(text, params);
}

export async function withTransaction(fn) {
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
