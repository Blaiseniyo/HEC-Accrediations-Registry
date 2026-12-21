import type { Tx } from '@/db'
import { type AuditChanges, auditLog } from '@/db/schema'

type AuditEntry = {
  entityType: 'institution' | 'program' | 'user' | 'evidence' | 'comment'
  entityId: string
  action: 'create' | 'update' | 'delete' | 'import'
  changes?: AuditChanges
  actorId: string
}

/** Call inside the transaction that makes the change, so the record and its audit entry commit together. */
export async function writeAudit(tx: Tx, entry: AuditEntry): Promise<void> {
  await tx.insert(auditLog).values({ ...entry, changes: entry.changes ?? {} })
}

/** Field-by-field differences between two snapshots, for the audit log. */
export function diff<T extends Record<string, unknown>>(before: T, after: T): AuditChanges {
  const changes: AuditChanges = {}
  for (const key of Object.keys(after)) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key]))
      changes[key] = { from: before[key] ?? null, to: after[key] ?? null }
  }
  return changes
}
