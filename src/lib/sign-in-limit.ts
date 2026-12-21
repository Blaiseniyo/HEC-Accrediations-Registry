import { eq, sql } from 'drizzle-orm'
import { db } from '@/db'
import { signInAttempt } from '@/db/schema'

/**
 * Sign-in rate limit (PRD §6): after 5 failed attempts for the same email from the same IP,
 * further attempts are refused until 15 minutes after the first failure. A successful
 * sign-in clears the counter. Stored in Postgres so it holds across restarts and instances.
 */
export const MAX_FAILURES = 5
export const WINDOW_MINUTES = 15

export function attemptKey(email: string, ip: string): string {
  return `${email.trim().toLowerCase()}|${ip}`
}

/** Minutes until the key may try again, or 0 when it is not blocked. */
export async function minutesUntilAllowed(key: string, now = new Date()): Promise<number> {
  const row = await db.query.signInAttempt.findFirst({ where: { key } })
  if (!row || row.failures < MAX_FAILURES) return 0
  const unblockAt = row.windowStart.getTime() + WINDOW_MINUTES * 60_000
  return Math.max(0, Math.ceil((unblockAt - now.getTime()) / 60_000))
}

export async function recordFailure(key: string): Promise<void> {
  // One atomic upsert: a window older than 15 minutes restarts at 1, otherwise it counts up.
  const expired = sql`${signInAttempt.windowStart} < now() - make_interval(mins => ${WINDOW_MINUTES})`
  await db
    .insert(signInAttempt)
    .values({ key, failures: 1, windowStart: new Date() })
    .onConflictDoUpdate({
      target: signInAttempt.key,
      set: {
        failures: sql`case when ${expired} then 1 else ${signInAttempt.failures} + 1 end`,
        windowStart: sql`case when ${expired} then now() else ${signInAttempt.windowStart} end`,
      },
    })
}

export async function clearFailures(key: string): Promise<void> {
  await db.delete(signInAttempt).where(eq(signInAttempt.key, key))
}
