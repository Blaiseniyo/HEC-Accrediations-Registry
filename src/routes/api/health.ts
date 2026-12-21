import { createFileRoute } from '@tanstack/react-router'
import { sql } from 'drizzle-orm'
import { db } from '@/db'
import { pingStorage } from '@/lib/storage'

// Public endpoint: report only up/down. Error details stay in the server log,
// because they can reveal hostnames, ports or credentials.
async function isUp(name: string, run: () => Promise<unknown>): Promise<boolean> {
  try {
    await run()
    return true
  } catch (error) {
    console.error(`[health] ${name} check failed`, error)
    return false
  }
}

export const Route = createFileRoute('/api/health')({
  server: {
    handlers: {
      GET: async () => {
        const [database, storage] = await Promise.all([
          isUp('database', () => db.execute(sql`select 1`)),
          isUp('storage', pingStorage),
        ])
        const ok = database && storage
        return Response.json({ ok, database, storage }, { status: ok ? 200 : 503 })
      },
    },
  },
})
