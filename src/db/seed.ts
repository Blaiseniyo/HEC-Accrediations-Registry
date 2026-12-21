// Idempotent setup and seed data (PRD §8). Run with `pnpm db:seed`.
import { db } from '@/db'
import { env, isProduction } from '@/env'
import { ensureBucket } from '@/lib/storage'
import { seedLevels } from './seed/levels'
import { seedRegistry } from './seed/registry'
import { adminAccess, seedUser, testUsers } from './seed/users'

// Known, printed password for local test accounts only; never used in production.
const TEST_PASSWORD = 'registry-test-2026'

await ensureBucket()
console.log('Storage bucket ready.')

await seedLevels()
console.log('Qualification levels 6 to 10 ready.')

const admin = await seedUser({
  name: 'System Administrator',
  email: env.SEED_ADMIN_EMAIL,
  password: env.SEED_ADMIN_PASSWORD,
  role: 'admin',
  access: adminAccess,
})
console.log(admin === 'created' ? `Administrator ${env.SEED_ADMIN_EMAIL} created.` : 'Administrator already exists.')

if (isProduction) {
  console.log('Production: sample users and records are not created.')
} else {
  for (const testUser of testUsers) {
    const result = await seedUser({ ...testUser, password: TEST_PASSWORD })
    console.log(`Test user ${testUser.email} (${testUser.name}): ${result}`)
  }
  console.log(`Test users sign in with the password "${TEST_PASSWORD}".`)

  const author = await db.query.user.findFirst({ where: { email: env.SEED_ADMIN_EMAIL.toLowerCase() } })
  if (!author) throw new Error('The administrator should exist by now')
  const created = await seedRegistry(author.id)
  console.log(`Sample registry: ${created} institution(s) created (existing ones are left as they are).`)
}

process.exit(0) // close the database pool
