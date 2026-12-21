import { createServerFn } from '@tanstack/react-start'
import { and, eq } from 'drizzle-orm'
import { db } from '@/db'
import { writeAudit } from '@/db/audit'
import { account, session } from '@/db/schema'
import { auth } from '@/lib/auth'
import { findPasswordLinkUser, revokePasswordLinks } from '@/lib/password-links'
import { forgetTrustedAddresses } from '@/lib/sign-in-limit'
import { validated } from '@/lib/validate'
import { passwordTokenSchema, setPasswordSchema } from '@/lib/validation/users'

// Public: reached from an invite or reset link. The unguessable token is the credential.

export type PasswordLinkInfo = { name: string; email: string; isInvite: boolean }

export const getPasswordLink = createServerFn({ method: 'GET' })
  .validator(validated(passwordTokenSchema))
  .handler(async ({ data }): Promise<PasswordLinkInfo | null> => {
    const userId = await findPasswordLinkUser(data.token)
    if (!userId) return null
    const owner = await db.query.user.findFirst({
      where: { id: userId, status: 'active' },
      columns: { name: true, email: true },
      with: { accounts: { columns: { id: true }, where: { providerId: 'credential' } } },
    })
    if (!owner) return null
    return { name: owner.name, email: owner.email, isInvite: owner.accounts.length === 0 }
  })

export const setPassword = createServerFn({ method: 'POST' })
  .validator(validated(setPasswordSchema))
  .handler(async ({ data }): Promise<{ ok: boolean }> => {
    const passwordHash = await (await auth.$context).password.hash(data.password)
    return db.transaction(async (tx) => {
      // Looked up inside the transaction and then deleted, so a link works exactly once.
      const userId = await findPasswordLinkUser(data.token, tx)
      const owner = userId && (await tx.query.user.findFirst({ where: { id: userId, status: 'active' } }))
      if (!owner) return { ok: false }

      const credential = and(eq(account.userId, owner.id), eq(account.providerId, 'credential'))
      const updated = await tx
        .update(account)
        .set({ password: passwordHash })
        .where(credential)
        .returning({ id: account.id })
      if (updated.length === 0) {
        await tx
          .insert(account)
          .values({ userId: owner.id, accountId: owner.id, providerId: 'credential', password: passwordHash })
      }
      await revokePasswordLinks(tx, owner.id)
      await tx.delete(session).where(eq(session.userId, owner.id)) // sign out anyone using the old password
      await forgetTrustedAddresses(tx, owner.email)
      await writeAudit(tx, {
        entityType: 'user',
        entityId: owner.id,
        action: 'update',
        actorId: owner.id,
        changes: { password: { from: null, to: updated.length === 0 ? 'set' : 'reset' } },
      })
      return { ok: true }
    })
  })
