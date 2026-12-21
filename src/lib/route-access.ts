import { redirect } from '@tanstack/react-router'
import type { CurrentUser } from '@/lib/access'
import { APP_PAGES, type AppPage, type PageAccess } from '@/lib/roles'

// Route-level checks (the second of the three permission layers). The server functions
// behind each page check again; these only decide what the browser shows.

/** Pages with their own screen. Programs are opened from an institution or an import. */
const pagePaths: Partial<Record<AppPage, string>> = {
  overview: '/',
  institutions: '/institutions',
  import: '/admin/import',
  users: '/admin/users',
}

/** For a route's beforeLoad: sends users without view rights to the no-access page. */
export function requireView(user: CurrentUser, page: AppPage): void {
  if (!user.access[page].view) throw redirect({ to: '/no-access' })
}

/** For a route's beforeLoad: forms that change data need edit rights. */
export function requireEdit(user: CurrentUser, page: AppPage): void {
  if (!user.access[page].edit) throw redirect({ to: '/no-access' })
}

/** Where to send a user whose access does not include the Overview. */
export function landingPath(access: PageAccess): string {
  const page = APP_PAGES.find((p) => access[p].view && pagePaths[p])
  return (page && pagePaths[page]) ?? '/no-access'
}
