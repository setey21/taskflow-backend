import 'dotenv/config';
import pg from 'pg';

const { Pool } = pg;
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL is required. Copy .env.example to .env and add your Neon connection string.');
}

export const pool = new Pool({ connectionString });

export async function verifyDatabaseConnection() {
  await pool.query('SELECT 1');
}
