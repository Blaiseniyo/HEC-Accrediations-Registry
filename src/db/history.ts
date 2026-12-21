import { db } from '@/db'
import type { AuditAction, AuditEntityType } from './audit'

export type HistoryEntry = {
  id: number
  action: AuditAction
  /** Names of the fields that changed. */
  fields: string[]
  /** For imports: the spreadsheet the change came from. */
  fileName: string | null
  actorName: string | null
  createdAt: Date
}

/** A record's audit entries, newest first, for the Change history cards. */
export async function loadHistory(entityType: AuditEntityType, entityId: string): Promise<HistoryEntry[]> {
  const rows = await db.query.auditLog.findMany({
    where: { entityType, entityId },
    orderBy: { createdAt: 'desc', id: 'desc' },
    limit: 50,
    columns: { id: true, action: true, changes: true, createdAt: true },
    with: { actor: { columns: { name: true } } },
  })
  return rows.map(({ actor, changes, ...row }) => {
    const file = changes.importFile?.to
    return {
      ...row,
      fields: Object.keys(changes).filter((key) => key !== 'importFile'),
      fileName: typeof file === 'string' ? file : null,
      actorName: actor?.name ?? null,
    }
  })
}
