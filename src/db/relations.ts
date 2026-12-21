import { defineRelations } from 'drizzle-orm'
import * as schema from './schema'

export const relations = defineRelations(schema, (r) => ({
  user: {
    sessions: r.many.session(),
    accounts: r.many.account(),
    permissions: r.many.pagePermission(),
  },
  session: {
    user: r.one.user({ from: r.session.userId, to: r.user.id }),
  },
  account: {
    user: r.one.user({ from: r.account.userId, to: r.user.id }),
  },
  auditLog: {
    actor: r.one.user({ from: r.auditLog.actorId, to: r.user.id }),
  },
  qualificationLevel: {
    programs: r.many.program(),
  },
  institution: {
    programs: r.many.program(),
    evidenceFiles: r.many.evidenceFile(),
  },
  program: {
    institution: r.one.institution({ from: r.program.institutionId, to: r.institution.id, optional: false }),
    qualification: r.one.qualificationLevel({ from: r.program.level, to: r.qualificationLevel.level, optional: false }),
    comments: r.many.programComment(),
    evidenceFiles: r.many.evidenceFile(),
  },
  evidenceFile: {
    institution: r.one.institution({ from: r.evidenceFile.institutionId, to: r.institution.id }),
    program: r.one.program({ from: r.evidenceFile.programId, to: r.program.id }),
  },
  programComment: {
    program: r.one.program({ from: r.programComment.programId, to: r.program.id, optional: false }),
    author: r.one.user({ from: r.programComment.authorId, to: r.user.id }),
  },
  pagePermission: {
    user: r.one.user({ from: r.pagePermission.userId, to: r.user.id }),
  },
}))
