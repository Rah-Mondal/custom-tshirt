import mysql, { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { env } from './env';

export const pool: Pool = mysql.createPool({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.database,
  waitForConnections: true,
  connectionLimit: env.db.connectionLimit,
  queueLimit: 0,
  charset: 'utf8mb4_unicode_ci',
  timezone: 'Z',
  supportBigNumbers: true,
  decimalNumbers: true,
});

export type Queryable = Pool | PoolConnection;

/** Run a SELECT and get typed rows back. */
export async function query<T = RowDataPacket>(
  sql: string,
  params: unknown[] = [],
  conn: Queryable = pool,
): Promise<T[]> {
  const [rows] = await conn.query(sql, params);
  return rows as T[];
}

/** Run a SELECT and get the first row (or null). */
export async function queryOne<T = RowDataPacket>(
  sql: string,
  params: unknown[] = [],
  conn: Queryable = pool,
): Promise<T | null> {
  const rows = await query<T>(sql, params, conn);
  return rows.length ? rows[0] : null;
}

/** Run an INSERT / UPDATE / DELETE. */
export async function execute(
  sql: string,
  params: unknown[] = [],
  conn: Queryable = pool,
): Promise<ResultSetHeader> {
  const [result] = await conn.query(sql, params);
  return result as ResultSetHeader;
}

/** Insert a row and return the new auto-increment id. */
export async function insert(
  sql: string,
  params: unknown[] = [],
  conn: Queryable = pool,
): Promise<number> {
  const result = await execute(sql, params, conn);
  return result.insertId;
}

/** Run a callback inside a transaction; rolls back on throw. */
export async function transaction<T>(handler: (conn: PoolConnection) => Promise<T>): Promise<T> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await handler(conn);
    await conn.commit();
    return result;
  } catch (error) {
    try {
      await conn.rollback();
    } catch {
      /* ignore rollback failure */
    }
    throw error;
  } finally {
    conn.release();
  }
}

export async function assertDatabaseConnection(): Promise<void> {
  const conn = await pool.getConnection();
  try {
    await conn.ping();
  } finally {
    conn.release();
  }
}

export type { ResultSetHeader, RowDataPacket, PoolConnection };
