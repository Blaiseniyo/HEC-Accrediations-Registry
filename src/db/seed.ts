// Idempotent setup and seed data (PRD §8). Run with `pnpm db:seed`.
import { env } from '@/env'
import { ensureBucket } from '@/lib/storage'
import { seedAdmin } from './seed/admin'

await ensureBucket()
console.log('Storage bucket ready.')

const admin = await seedAdmin(env.SEED_ADMIN_EMAIL, env.SEED_ADMIN_PASSWORD)
console.log(admin === 'created' ? `Administrator ${env.SEED_ADMIN_EMAIL} created.` : 'Administrator already exists.')

// Development-only sample data is added feature by feature from feat/03.
process.exit(0) // close the database pool
