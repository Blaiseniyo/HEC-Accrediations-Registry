// Drops every table so `pnpm db:reset` can migrate and seed from scratch. Development only.
import { Client } from 'pg'

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to reset the database when NODE_ENV=production.')
  process.exit(1)
}

const client = new Client({ connectionString: process.env.DATABASE_URL })
await client.connect()
await client.query('drop schema if exists drizzle cascade; drop schema public cascade; create schema public;')
await client.end()
console.log('Database dropped.')
