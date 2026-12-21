import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { auth } from '@/lib/auth'
import type { UserRole } from '@/lib/roles'

export type CurrentUser = { id: string; name: string; email: string; role: UserRole }

/** The signed-in user, or null. Used by route guards; safe to send to the browser. */
export const getCurrentUser = createServerFn({ method: 'GET' }).handler(async (): Promise<CurrentUser | null> => {
  const session = await auth.api.getSession({ headers: getRequestHeaders() })
  if (session?.user.status !== 'active') return null
  const { id, name, email, role } = session.user
  return { id, name, email, role: role as UserRole }
})
