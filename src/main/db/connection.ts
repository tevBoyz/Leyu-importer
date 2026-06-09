import mysql, { type Pool, type PoolConnection } from 'mysql2/promise'
import type { DbConnectionConfig } from '@shared/types'

export function createPool(config: DbConnectionConfig): Pool {
  return mysql.createPool({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    database: config.database,
    waitForConnections: true,
    connectionLimit: 5
  })
}

export async function withConnection<T>(
  config: DbConnectionConfig,
  fn: (conn: PoolConnection) => Promise<T>
): Promise<T> {
  const pool = createPool(config)
  const conn = await pool.getConnection()
  try {
    return await fn(conn)
  } finally {
    conn.release()
    await pool.end()
  }
}

export async function testDbConnection(config: DbConnectionConfig): Promise<void> {
  await withConnection(config, async (conn) => {
    await conn.query('SELECT 1')
  })
}
