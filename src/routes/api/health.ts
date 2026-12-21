import { createFileRoute } from '@tanstack/react-router'
import { sql } from 'drizzle-orm'
import { db } from '@/db'
import { checkStorage } from '@/lib/storage'

type Check = { ok: true } | { ok: false; error: string }

async function check(run: () => Promise<unknown>): Promise<Check> {
  try {
    await run()
    return { ok: true }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message || error.name : String(error) }
  }
}

export const Route = createFileRoute('/api/health')({
  server: {
    handlers: {
      GET: async () => {
        const [database, storage] = await Promise.all([check(() => db.execute(sql`select 1`)), check(checkStorage)])
        const ok = database.ok && storage.ok
        return Response.json({ ok, database, storage }, { status: ok ? 200 : 503 })
      },
    },
  },
})
