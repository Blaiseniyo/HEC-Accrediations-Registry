// Idempotent setup and seed data (PRD §8). Run with `pnpm db:seed`.
import { ensureBucket } from '@/lib/storage'

await ensureBucket()
console.log('Storage bucket ready.')

// Seed records are added feature by feature.
