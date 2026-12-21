import { getRequestHeaders, setResponseStatus } from '@tanstack/react-start/server'
import { db } from '@/db'
import { auth } from '@/lib/auth'
import { type AccessLevel, type AppPage, canAccess, effectiveAccess, type PageAccess, type UserRole } from '@/lib/roles'

// Server only. The permission check every server function runs before touching data (PRD §6).

export type CurrentUser = { id: string; name: string; email: string; role: UserRole; access: PageAccess }

/** The signed-in, active user with their page access, or null. */
export async function loadCurrentUser(): Promise<CurrentUser | null> {
  const session = await auth.api.getSession({ headers: getRequestHeaders() })
  if (session?.user.status !== 'active') return null
  const { id, name, email } = session.user
  const role = session.user.role as UserRole
  const rows = role === 'admin' ? [] : await db.query.pagePermission.findMany({ where: { userId: id } })
  return { id, name, email, role, access: effectiveAccess(role, rows) }
}

export class AccessError extends Error {}

/** Returns the current user, or stops the request with 401 (signed out) or 403 (no right). */
export async function requirePage(page: AppPage, level: AccessLevel): Promise<CurrentUser> {
  const user = await loadCurrentUser()
  if (!user) {
    setResponseStatus(401)
    throw new AccessError('Your session has ended. Sign in again.')
  }
  if (!canAccess(user.access, page, level)) {
    setResponseStatus(403)
    throw new AccessError("You don't have access to do this.")
  }
  return user
}
