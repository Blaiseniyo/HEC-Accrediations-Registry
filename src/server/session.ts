import { createServerFn } from '@tanstack/react-start'
import { type CurrentUser, loadCurrentUser } from '@/lib/access'

export type { CurrentUser }

/** The signed-in user with their page access, or null. Used by route guards; safe to send to the browser. */
export const getCurrentUser = createServerFn({ method: 'GET' }).handler(() => loadCurrentUser())
