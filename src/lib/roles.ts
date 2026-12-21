// Roles, pages and page access (PRD §6). Pure and safe to use in the browser.

export const USER_ROLES = ['viewer', 'editor', 'admin'] as const
export type UserRole = (typeof USER_ROLES)[number]

export const roleLabels: Record<UserRole, string> = {
  admin: 'Administrator',
  editor: 'Editor',
  viewer: 'Viewer',
}

export const APP_PAGES = ['overview', 'institutions', 'programs', 'import', 'users'] as const
export type AppPage = (typeof APP_PAGES)[number]

export const pageLabels: Record<AppPage, string> = {
  overview: 'Overview',
  institutions: 'Institutions',
  programs: 'Programs',
  import: 'Import data',
  users: 'Users & access',
}

/** The Overview is a dashboard: it can be viewed, never edited. */
export const VIEW_ONLY_PAGES: readonly AppPage[] = ['overview']

export type PageRight = { view: boolean; edit: boolean }
export type PageAccess = Record<AppPage, PageRight>
export type AccessLevel = 'view' | 'edit'

function accessFrom(rights: Partial<Record<AppPage, AccessLevel>>): PageAccess {
  const access = {} as PageAccess
  for (const page of APP_PAGES) {
    const level = rights[page]
    access[page] = { view: level !== undefined, edit: level === 'edit' }
  }
  return access
}

/** The access a role starts with; administrators can then tick or untick boxes (except for admins). */
export const roleTemplates: Record<UserRole, PageAccess> = {
  admin: accessFrom({ overview: 'view', institutions: 'edit', programs: 'edit', import: 'edit', users: 'edit' }),
  editor: accessFrom({ overview: 'view', institutions: 'edit', programs: 'edit', import: 'edit' }),
  viewer: accessFrom({ overview: 'view', institutions: 'view', programs: 'view' }),
}

export const noAccess: PageAccess = accessFrom({})

/** Stored rows → access. Administrators always have everything, whatever is stored. */
export function effectiveAccess(
  role: UserRole,
  rows: readonly { page: AppPage; canView: boolean; canEdit: boolean }[],
) {
  if (role === 'admin') return roleTemplates.admin
  const access = structuredClone(noAccess)
  for (const row of rows) access[row.page] = { view: row.canView || row.canEdit, edit: row.canEdit }
  return normaliseAccess(access)
}

/** Edit implies view, and view-only pages can never be edited. */
export function normaliseAccess(access: PageAccess): PageAccess {
  const result = structuredClone(access)
  for (const page of APP_PAGES) {
    const right = result[page]
    if (VIEW_ONLY_PAGES.includes(page)) right.edit = false
    if (right.edit) right.view = true
  }
  return result
}

export function canAccess(access: PageAccess, page: AppPage, level: AccessLevel): boolean {
  return access[page][level]
}

/** The first page a user may open, used after sign-in when the Overview is not theirs. */
export function firstViewablePage(access: PageAccess): AppPage | undefined {
  return APP_PAGES.find((page) => access[page].view)
}

/** One-line summary for the users table, e.g. "Institutions, Programs · can edit". */
export function accessSummary(role: UserRole, access: PageAccess): string {
  if (role === 'admin') return 'All pages · can edit'
  const editable = APP_PAGES.filter((page) => access[page].edit).map((page) => pageLabels[page])
  if (editable.length > 0) return `${editable.join(', ')} · can edit`
  const viewable = APP_PAGES.filter((page) => access[page].view).map((page) => pageLabels[page])
  return viewable.length > 0 ? `${viewable.join(', ')} · view only` : 'No pages'
}

/**
 * True when `access` gives nothing beyond `limit`. Someone who manages users without being an
 * administrator can only hand out, or take over through an invite link, access they already have.
 */
export function isWithin(access: PageAccess, limit: PageAccess): boolean {
  return APP_PAGES.every((page) => (!access[page].view || limit[page].view) && (!access[page].edit || limit[page].edit))
}

/** `access` trimmed to what `limit` allows, e.g. a role template for someone who is not an administrator. */
export function limitAccess(access: PageAccess, limit: PageAccess): PageAccess {
  const result = structuredClone(access)
  for (const page of APP_PAGES) {
    result[page] = { view: access[page].view && limit[page].view, edit: access[page].edit && limit[page].edit }
  }
  return normaliseAccess(result)
}
