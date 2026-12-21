import { pgEnum } from 'drizzle-orm/pg-core'
import { APP_PAGES } from '@/lib/roles'

export const userRole = pgEnum('user_role', ['admin', 'editor', 'viewer'])
export const userStatus = pgEnum('user_status', ['active', 'disabled'])
export const appPage = pgEnum('app_page', APP_PAGES)
export const auditAction = pgEnum('audit_action', ['create', 'update', 'delete', 'import'])
