import { defineConfig } from 'drizzle-kit'

// .env is optional: CI and production set variables directly.
try {
  process.loadEnvFile('.env')
} catch {}

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema/index.ts',
  out: './src/db/migrations',
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
})
