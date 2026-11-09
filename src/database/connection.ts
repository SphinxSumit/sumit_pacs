import { Pool } from 'pg';
import { CONFIG } from '../config/env';

export const pgPool = new Pool({
  connectionString: CONFIG.DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30000,
});

pgPool.on('error', (err) => {
  console.error('[PostgreSQL Pool Error] Unexpected error on idle client:', err);
});