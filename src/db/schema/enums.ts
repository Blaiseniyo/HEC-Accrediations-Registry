import { pgEnum } from 'drizzle-orm/pg-core'
import { EVIDENCE_KINDS, EVIDENCE_VERDICTS } from '@/lib/evidence'
import { APP_PAGES } from '@/lib/roles'

export const userRole = pgEnum('user_role', ['admin', 'editor', 'viewer'])
export const userStatus = pgEnum('user_status', ['active', 'disabled'])
export const appPage = pgEnum('app_page', APP_PAGES)
export const auditAction = pgEnum('audit_action', ['create', 'update', 'delete', 'import'])
export const ownership = pgEnum('ownership', ['public', 'private'])
export const evidenceVerdict = pgEnum('evidence_verdict', EVIDENCE_VERDICTS)
export const approvalStatus = pgEnum('approval_status', ['approved', 'not_approved'])
export const evidenceKind = pgEnum('evidence_kind', EVIDENCE_KINDS)
export const commentSource = pgEnum('comment_source', ['user', 'import'])
export const importMode = pgEnum('import_mode', ['institutions_only', 'institutions_and_programs'])
export const importStatus = pgEnum('import_status', ['validated', 'committed', 'failed'])
