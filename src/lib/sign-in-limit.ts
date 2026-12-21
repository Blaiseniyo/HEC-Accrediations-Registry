import { eq, sql } from 'drizzle-orm'
import { db, type Tx } from '@/db'
import { signInAttempt, trustedSignIn } from '@/db/schema'

/**
 * Sign-in rate limit (PRD §6), stored in Postgres so it holds across restarts and instances.
 * - 5 attempts per email + IP within 15 minutes of the first (the PRD rule).
 * - 20 attempts per email from any IP, so rotating addresses does not help an attacker.
 *   An address that signed in to that account in the last 30 days is exempt (the 5-per-address
 *   limit still applies), so an outsider cannot lock staff out from their usual network.
 * A successful sign-in clears its email + IP counter and marks the address as known. The
 * per-email counter is left to expire, so a real sign-in does not hand an attacker new guesses.
 */
export const MAX_FAILURES = 5
export const MAX_FAILURES_PER_EMAIL = 20
export const WINDOW_MINUTES = 15
const ANY_IP = '*'
export const UNKNOWN_IP = 'unknown'
const TRUST_DAYS = 30

export function attemptKey(email: string, ip: string): string {
  return `${email.trim().toLowerCase()}|${ip}`
}

/** Counts this attempt and returns the minutes it is blocked for (0 = go ahead). */
export async function checkAttempt(email: string, ip: string): Promise<number> {
  const pairKey = attemptKey(email, ip)
  const waitForPair = await reserveAttempt(pairKey, MAX_FAILURES)
  if (waitForPair > 0) return waitForPair
  if (await isTrusted(pairKey, ip)) return 0
  return reserveAttempt(attemptKey(email, ANY_IP), MAX_FAILURES_PER_EMAIL)
}

/** An address counts as known for 30 days after its last successful sign-in; an unknown address never does. */
async function isTrusted(pairKey: string, ip: string): Promise<boolean> {
  if (ip === UNKNOWN_IP) return false
  const row = await db.query.trustedSignIn.findFirst({ where: { key: pairKey }, columns: { lastSuccessAt: true } })
  return !!row && Date.now() - row.lastSuccessAt.getTime() < TRUST_DAYS * 24 * 60 * 60 * 1000
}

export async function recordSuccess(email: string, ip: string): Promise<void> {
  const pairKey = attemptKey(email, ip)
  await db.transaction(async (tx) => {
    await tx.delete(signInAttempt).where(eq(signInAttempt.key, pairKey))
    if (ip === UNKNOWN_IP) return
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

/** After a password change or when an account is disabled, its known addresses must earn trust again. */
export async function forgetTrustedAddresses(tx: Tx, email: string): Promise<void> {
  await tx.delete(trustedSignIn).where(sql`starts_with(${trustedSignIn.key}, ${attemptKey(email, '')})`)
}
