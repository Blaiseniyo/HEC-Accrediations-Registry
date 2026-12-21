import { createServerFn } from '@tanstack/react-start'
import { and, eq, ne, sql } from 'drizzle-orm'
import { db, type Tx } from '@/db'
import { diff, writeAudit } from '@/db/audit'
import { pagePermission, session, user } from '@/db/schema'
import { env } from '@/env'
import { type CurrentUser, requirePage } from '@/lib/access'
import { issuePasswordLink, revokePasswordLinks } from '@/lib/password-links'
import {
  APP_PAGES,
  effectiveAccess,
  isWithin,
  normaliseAccess,
  type PageAccess,
  roleTemplates,
  type UserRole,
} from '@/lib/roles'
import { forgetTrustedAddresses } from '@/lib/sign-in-limit'
import { validated } from '@/lib/validate'
import { newUserSchema, updateUserSchema, userIdSchema, userStatusSchema } from '@/lib/validation/users'

export type UserRow = {
  id: string
  name: string
  email: string
  role: UserRole
  status: 'active' | 'disabled'
  /** Invited but has not set a password yet. */
  invited: boolean
  access: PageAccess
}

/** Expected refusals come back as data so the form can show them next to the right field. */
export type UserActionResult<T = object> = ({ ok: true } & T) | { ok: false; field?: 'email' | 'name'; message: string }

const refuse = (message: string, field?: 'email' | 'name') => ({ ok: false, message, field }) as const

export const listUsers = createServerFn({ method: 'GET' }).handler(async () => {
  await requirePage('users', 'view')
  const rows = await db.query.user.findMany({
    orderBy: { name: 'asc' },
    columns: { id: true, name: true, email: true, role: true, status: true },
    with: {
      permissions: { columns: { page: true, canView: true, canEdit: true } },
      accounts: { columns: { providerId: true }, where: { providerId: 'credential' } },
    },
  })
  const users: UserRow[] = rows.map(({ permissions, accounts, ...row }) => ({
    ...row,
    invited: accounts.length === 0,
    access: effectiveAccess(row.role, permissions),
  }))
  return { users, allowedDomain: env.ALLOWED_EMAIL_DOMAIN }
})

export const createUser = createServerFn({ method: 'POST' })
  .validator((data: unknown) => validated(newUserSchema(env.ALLOWED_EMAIL_DOMAIN))(data))
  .handler(async ({ data }): Promise<UserActionResult<{ link: string }>> => {
    const actor = await requirePage('users', 'edit')
    const access = accessToStore(data.role, data.access)
    const refusal = delegationRefusal(actor, { role: data.role, access })
    if (refusal) return refuse(refusal)
    try {
      const link = await db.transaction(async (tx) => {
        const [created] = await tx
          .insert(user)
          .values({ name: data.name, email: data.email, role: data.role, emailVerified: true })
          .returning({ id: user.id })
        if (!created) throw new Error('User was not created')
        await savePermissions(tx, created.id, access)
        await writeAudit(tx, {
          entityType: 'user',
          entityId: created.id,
          action: 'create',
          actorId: actor.id,
          changes: diff({}, { name: data.name, email: data.email, role: data.role, access }),
        })
        return issuePasswordLink(tx, created.id)
      })
      return { ok: true, link }
    } catch (error) {
      if (isUniqueViolation(error)) return refuse('A user with this email already exists.', 'email')
      throw error
    }
  })

export const updateUser = createServerFn({ method: 'POST' })
  .validator(validated(updateUserSchema))
  .handler(async ({ data }): Promise<UserActionResult> => {
    const actor = await requirePage('users', 'edit')
    return db.transaction(async (tx) => {
      const target = await lockUsers(tx, data.id)
      if (!target) return refuse('This user no longer exists.')
      if (target.id === actor.id) return refuse("You can't change your own role or access.")
      const current = { role: target.role, access: effectiveAccess(target.role, target.permissions) }
      const refusal =
        delegationRefusal(actor, current) ??
        delegationRefusal(actor, { role: data.role, access: accessToStore(data.role, data.access) })
      if (refusal) return refuse(refusal)
      if (target.role === 'admin' && data.role !== 'admin' && target.status === 'active') {
        if (await isLastActiveAdmin(tx, target.id))
          return refuse('This is the last active administrator. Make someone else an administrator first.')
      }

      const before = { name: target.name, role: target.role, access: effectiveAccess(target.role, target.permissions) }
      const after = { name: data.name, role: data.role, access: accessToStore(data.role, data.access) }
      await tx.update(user).set({ name: after.name, role: after.role }).where(eq(user.id, target.id))
      await savePermissions(tx, target.id, after.access)
      const changes = diff(before, after)
      if (Object.keys(changes).length > 0) {
        await writeAudit(tx, { entityType: 'user', entityId: target.id, action: 'update', actorId: actor.id, changes })
      }
      return { ok: true }
    })
  })

export const setUserStatus = createServerFn({ method: 'POST' })
  .validator(validated(userStatusSchema))
  .handler(async ({ data }): Promise<UserActionResult> => {
    const actor = await requirePage('users', 'edit')
    return db.transaction(async (tx) => {
      const target = await lockUsers(tx, data.id)
      if (!target) return refuse('This user no longer exists.')
      if (target.status === data.status) return { ok: true }
      if (target.id === actor.id) return refuse("You can't disable your own account.")
      const refusal = delegationRefusal(actor, {
        role: target.role,
        access: effectiveAccess(target.role, target.permissions),
      })
      if (refusal) return refuse(refusal)
      if (data.status === 'disabled' && target.role === 'admin' && (await isLastActiveAdmin(tx, target.id))) {
        return refuse('This is the last active administrator and cannot be disabled.')
      }

      await tx.update(user).set({ status: data.status }).where(eq(user.id, target.id))
      if (data.status === 'disabled') {
        // Signed out everywhere at once: sessions are checked against the database on every request.
        await tx.delete(session).where(eq(session.userId, target.id))
        await revokePasswordLinks(tx, target.id)
        await forgetTrustedAddresses(tx, target.email)
      }
      await writeAudit(tx, {
        entityType: 'user',
        entityId: target.id,
        action: 'update',
        actorId: actor.id,
        changes: { status: { from: target.status, to: data.status } },
      })
      return { ok: true }
    })
  })

/** A new invite (no password yet) or a password reset link. The current password keeps working until the link is used. */
export const createPasswordLink = createServerFn({ method: 'POST' })
  .validator(validated(userIdSchema))
  .handler(async ({ data }): Promise<UserActionResult<{ link: string }>> => {
    const actor = await requirePage('users', 'edit')
    return db.transaction(async (tx) => {
      const target = await lockUsers(tx, data.id)
      if (!target) return refuse('This user no longer exists.')
      if (target.status !== 'active') return refuse('Enable this user before sending a link.')
      // Whoever holds a link can sign in as that user, so a reset of an existing password is for
      // administrators only, and an invite only for access the actor already has.
      const hasPassword = target.accounts.length > 0
      if (hasPassword && actor.role !== 'admin') return refuse('Only an administrator can reset passwords.')
      const refusal = delegationRefusal(actor, {
        role: target.role,
        access: effectiveAccess(target.role, target.permissions),
      })
      if (refusal) return refuse(refusal)
      const link = await issuePasswordLink(tx, target.id)
      await writeAudit(tx, {
        entityType: 'user',
        entityId: target.id,
        action: 'update',
        actorId: actor.id,
        changes: { passwordLink: { from: null, to: 'issued' } },
      })
      return { ok: true, link }
    })
  })

// Every change that could remove an administrator takes this lock first, so two admins demoting
// each other at the same moment cannot both succeed and leave the system without one.
const USER_ADMIN_LOCK = 4_201_002

async function lockUsers(tx: Tx, id: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(${USER_ADMIN_LOCK})`)
  return tx.query.user.findFirst({
    where: { id },
    columns: { id: true, name: true, email: true, role: true, status: true },
    with: {
      permissions: { columns: { page: true, canView: true, canEdit: true } },
      accounts: { columns: { id: true }, where: { providerId: 'credential' } },
    },
  })
}

/**
 * Users who manage accounts without being administrators may only deal with administrators'
 * equals or less: no Administrator role and no access beyond their own. Otherwise they could
 * create or take over a more powerful account.
 */
function delegationRefusal(actor: CurrentUser, subject: { role: UserRole; access: PageAccess }): string | undefined {
  if (actor.role === 'admin') return undefined
  if (subject.role === 'admin') return 'Only an administrator can manage administrators.'
  if (!isWithin(subject.access, actor.access)) return 'You can only give or manage access that you have yourself.'
  return undefined
}

async function isLastActiveAdmin(tx: Tx, excludingId: string): Promise<boolean> {
  const [others] = await tx
    .select({ count: sql<number>`count(*)::int` })
    .from(user)
    .where(and(eq(user.role, 'admin'), eq(user.status, 'active'), ne(user.id, excludingId)))
  return (others?.count ?? 0) === 0
}

function accessToStore(role: UserRole, access: PageAccess): PageAccess {
  return role === 'admin' ? roleTemplates.admin : normaliseAccess(access)
}

async function savePermissions(tx: Tx, userId: string, access: PageAccess): Promise<void> {
  await tx.delete(pagePermission).where(eq(pagePermission.userId, userId))
  await tx
    .insert(pagePermission)
    .values(APP_PAGES.map((page) => ({ userId, page, canView: access[page].view, canEdit: access[page].edit })))
}

function isUniqueViolation(error: unknown): boolean {
  const cause = error instanceof Error && 'cause' in error ? error.cause : error
  return typeof cause === 'object' && cause !== null && 'code' in cause && cause.code === '23505'
}
