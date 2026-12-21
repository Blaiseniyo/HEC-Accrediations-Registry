import { eq, sql } from 'drizzle-orm'
import { db } from '@/db'
import { signInAttempt, trustedSignIn } from '@/db/schema'

/**
 * Sign-in rate limit (PRD §6), stored in Postgres so it holds across restarts and instances.
 * - 5 attempts per email + IP within 15 minutes of the first (the PRD rule).
 * - 20 attempts per email from any IP, so rotating addresses does not help an attacker.
 *   An address that has signed in to that account before is exempt, so an outsider
 *   cannot lock staff out from their usual network.
 * A successful sign-in clears its email + IP counter and marks the address as known. The
 * per-email counter is left to expire, so a real sign-in does not hand an attacker new guesses.
 */
export const MAX_FAILURES = 5
export const MAX_FAILURES_PER_EMAIL = 20
export const WINDOW_MINUTES = 15
const ANY_IP = '*'

export function attemptKey(email: string, ip: string): string {
  return `${email.trim().toLowerCase()}|${ip}`
}

/** Counts this attempt and returns the minutes it is blocked for (0 = go ahead). */
export async function checkAttempt(email: string, ip: string): Promise<number> {
  const pairKey = attemptKey(email, ip)
  const waitForPair = await reserveAttempt(pairKey, MAX_FAILURES)
  if (waitForPair > 0) return waitForPair
  const known = await db.query.trustedSignIn.findFirst({ where: { key: pairKey }, columns: { key: true } })
  if (known) return 0
  return reserveAttempt(attemptKey(email, ANY_IP), MAX_FAILURES_PER_EMAIL)
}

export async function recordSuccess(email: string, ip: string): Promise<void> {
  const pairKey = attemptKey(email, ip)
  await db.transaction(async (tx) => {
    await tx.delete(signInAttempt).where(eq(signInAttempt.key, pairKey))
    await tx
      .insert(trustedSignIn)
      .values({ key: pairKey, lastSuccessAt: new Date() })
      .onConflictDoUpdate({ target: trustedSignIn.key, set: { lastSuccessAt: sql`now()` } })
  })
}

/**
 * Counts this attempt before the password is checked, in one atomic upsert, and returns the
 * minutes the key is blocked for (0 = go ahead). Reserving first means parallel requests cannot
 * all slip in under the limit. A successful sign-in clears the count again.
 */
async function reserveAttempt(key: string, max: number, now = new Date()): Promise<number> {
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
