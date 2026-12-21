import { eq, sql } from 'drizzle-orm'
import { db } from '@/db'
import { signInAttempt } from '@/db/schema'

/**
 * Sign-in rate limit (PRD §6): after 5 failed attempts for the same email from the same IP,
 * further attempts are refused until 15 minutes after the first failure. A second, looser
 * counter per email (any IP) stops guessing from many addresses. A successful sign-in clears
 * both. Stored in Postgres so it holds across restarts and instances.
 */
export const MAX_FAILURES = 5
export const MAX_FAILURES_PER_EMAIL = 20
export const WINDOW_MINUTES = 15
const ANY_IP = '*'

export function attemptKey(email: string, ip: string): string {
  return `${email.trim().toLowerCase()}|${ip}`
}

/** The counters one attempt touches, each with the number of failures that blocks it. */
export function attemptKeys(email: string, ip: string): { key: string; max: number }[] {
  return [
    { key: attemptKey(email, ip), max: MAX_FAILURES },
    { key: attemptKey(email, ANY_IP), max: MAX_FAILURES_PER_EMAIL },
  ]
}

/**
 * Counts this attempt before the password is checked, in one atomic upsert, and returns the
 * minutes the key is blocked for (0 = go ahead). Reserving first means parallel requests cannot
 * all slip in under the limit. A successful sign-in clears the count again.
 */
export async function reserveAttempt(key: string, max: number, now = new Date()): Promise<number> {
  const expired = sql`${signInAttempt.windowStart} < now() - make_interval(mins => ${WINDOW_MINUTES})`
  const [row] = await db
    .insert(signInAttempt)
    .values({ key, failures: 1, windowStart: now })
    .onConflictDoUpdate({
      target: signInAttempt.key,
      set: {
        // A window older than 15 minutes restarts at 1, otherwise it counts up.
        failures: sql`case when ${expired} then 1 else ${signInAttempt.failures} + 1 end`,
        windowStart: sql`case when ${expired} then now() else ${signInAttempt.windowStart} end`,
      },
    })
    .returning({ failures: signInAttempt.failures, windowStart: signInAttempt.windowStart })
  if (!row || row.failures <= max) return 0
  const unblockAt = row.windowStart.getTime() + WINDOW_MINUTES * 60_000
  return Math.max(1, Math.ceil((unblockAt - now.getTime()) / 60_000))
}

export async function clearFailures(key: string): Promise<void> {
  await db.delete(signInAttempt).where(eq(signInAttempt.key, key))
}
