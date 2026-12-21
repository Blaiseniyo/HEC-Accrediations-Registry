// Idempotent setup and seed data (PRD §8). Run with `pnpm db:seed`.
import { env, isProduction } from '@/env'
import { ensureBucket } from '@/lib/storage'
import { adminAccess, seedUser, testUsers } from './seed/users'

// Known, printed password for local test accounts only; never used in production.
const TEST_PASSWORD = 'registry-test-2026'

await ensureBucket()
console.log('Storage bucket ready.')

const admin = await seedUser({
  name: 'System Administrator',
  email: env.SEED_ADMIN_EMAIL,
  password: env.SEED_ADMIN_PASSWORD,
  role: 'admin',
  access: adminAccess,
})
console.log(admin === 'created' ? `Administrator ${env.SEED_ADMIN_EMAIL} created.` : 'Administrator already exists.')

if (!isProduction) {
  for (const testUser of testUsers) {
    const result = await seedUser({ ...testUser, password: TEST_PASSWORD })
    console.log(`Test user ${testUser.email} (${testUser.name}): ${result}`)
  }
  console.log(`Test users sign in with the password "${TEST_PASSWORD}".`)
}

process.exit(0) // close the database pool
