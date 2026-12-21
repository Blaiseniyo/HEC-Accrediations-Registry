import { createHash, randomBytes } from 'node:crypto'
import { and, eq, gt, sql } from 'drizzle-orm'
import type { Tx } from '@/db'
import { db } from '@/db'
import { verification } from '@/db/schema'
import { env } from '@/env'

// Server only. One-time links that let a user set their password: sent as an invite to new
// users and as a reset by administrators (PRD §6). Valid 72 hours. Only a hash of the token is
// stored, so a database leak does not reveal working links.

const LINK_HOURS = 72
const PREFIX = 'set-password:'

const hash = (token: string) => createHash('sha256').update(token).digest('base64url')

/** Replaces any earlier link for the user and returns the new URL to give them. */
export async function issuePasswordLink(tx: Tx, userId: string): Promise<string> {
  await revokePasswordLinks(tx, userId)
  const token = randomBytes(32).toString('base64url')
  await tx.insert(verification).values({
    identifier: PREFIX + hash(token),
    value: userId,
    expiresAt: new Date(Date.now() + LINK_HOURS * 60 * 60 * 1000),
  })
  return new URL(`/set-password/${token}`, env.BETTER_AUTH_URL).toString()
}

export async function revokePasswordLinks(tx: Tx, userId: string): Promise<void> {
  await tx
    .delete(verification)
    .where(and(eq(verification.value, userId), sql`starts_with(${verification.identifier}, ${PREFIX})`))
}

/** The user a still-valid link belongs to, or undefined. */
export async function findPasswordLinkUser(token: string, client: Tx | typeof db = db): Promise<string | undefined> {
  const [row] = await client
    .select({ userId: verification.value })
    .from(verification)
    .where(and(eq(verification.identifier, PREFIX + hash(token)), gt(verification.expiresAt, new Date())))
    .limit(1)
  return row?.userId
}
