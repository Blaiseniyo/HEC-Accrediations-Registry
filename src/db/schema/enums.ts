import { pgEnum } from 'drizzle-orm/pg-core'

export const userRole = pgEnum('user_role', ['admin', 'editor', 'viewer'])
export const userStatus = pgEnum('user_status', ['active', 'disabled'])
