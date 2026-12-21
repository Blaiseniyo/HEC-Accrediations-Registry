import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import { env } from '@/env'
import { relations } from './relations'

// Reuse one pool across Vite hot reloads in development.
const globalForDb = globalThis as unknown as { pgPool?: Pool }
const pool = globalForDb.pgPool ?? new Pool({ connectionString: env.DATABASE_URL, max: 10 })
if (env.NODE_ENV !== 'production') globalForDb.pgPool = pool

export const db = drizzle({ client: pool, relations })
export type Db = typeof db
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
