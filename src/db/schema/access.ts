import { sql } from 'drizzle-orm'
import { bigint, boolean, check, index, jsonb, primaryKey, snakeCase, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { user } from './auth'
import { appPage, auditAction } from './enums'

/** What each user may view or edit, per page (PRD §6). Administrators have everything regardless. */
export const pagePermission = snakeCase.table(
  'page_permissions',
  {
    userId: uuid()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    page: appPage().notNull(),
    canView: boolean().notNull(),
    canEdit: boolean().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.page] }),
    check('page_permissions_edit_needs_view', sql`not ${t.canEdit} or ${t.canView}`),
  ],
)

export type AuditChanges = Record<string, { from: unknown; to: unknown }>

/** Every create, update, delete and import, written in the same transaction as the change. */
export const auditLog = snakeCase.table(
  'audit_log',
  {
    id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    entityType: text().notNull(),
    entityId: uuid().notNull(),
    action: auditAction().notNull(),
    changes: jsonb().$type<AuditChanges>().notNull().default({}),
    actorId: uuid().references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('audit_log_entity_index').on(t.entityType, t.entityId, t.createdAt.desc())],
)
