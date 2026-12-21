import { createServerFn } from '@tanstack/react-start'
import { and, asc, eq, isNull, sql } from 'drizzle-orm'
import { db } from '@/db'
import { evidenceFile, institution, program, programComment } from '@/db/schema'
import { requirePage } from '@/lib/access'
import { todayIso } from '@/lib/dates'
import type { EvidenceKind } from '@/lib/evidence'
import { dueStatusSql, programStatusSql } from '@/lib/review'
import { validated } from '@/lib/validate'
import { recordIdSchema } from '@/lib/validation/registry'

const notDeleted = isNull(program.deletedAt)

/** Every institution with its program counts, in one aggregate query. The list is small, so it is filtered in the browser. */
export const listInstitutions = createServerFn({ method: 'GET' }).handler(async () => {
  await requirePage('institutions', 'view')
  const today = todayIso()
  const programStatus = programStatusSql(program, today)
  return db
    .select({
      id: institution.id,
      name: institution.name,
      acronym: institution.acronym,
      ownership: institution.ownership,
      mainCampus: institution.mainCampus,
      accreditationDate: institution.accreditationDate,
      lastReviewDate: institution.lastReviewDate,
      nextReviewDate: institution.nextReviewDate,
      reviewStatus: dueStatusSql(institution.nextReviewDate, today),
      programCount: sql<number>`count(${program.id})::int`,
      overdueCount: sql<number>`(count(${program.id}) filter (where ${programStatus} = 'overdue'))::int`,
    })
    .from(institution)
    .leftJoin(program, and(eq(program.institutionId, institution.id), notDeleted))
    .where(isNull(institution.deletedAt))
    .groupBy(institution.id)
    .orderBy(sql`lower(${institution.name})`)
})

export type InstitutionRow = Awaited<ReturnType<typeof listInstitutions>>[number]

/** One institution, its current evidence and its programs. Returns null when it does not exist or was removed. */
export const getInstitution = createServerFn({ method: 'GET' })
  .validator(validated(recordIdSchema))
  .handler(async ({ data }) => {
    const user = await requirePage('institutions', 'view')
    const today = todayIso()

    const [row] = await db
      .select({
        id: institution.id,
        name: institution.name,
        acronym: institution.acronym,
        ownership: institution.ownership,
        mainCampus: institution.mainCampus,
        accreditationDate: institution.accreditationDate,
        lastReviewDate: institution.lastReviewDate,
        nextReviewDate: institution.nextReviewDate,
        reviewStatus: dueStatusSql(institution.nextReviewDate, today),
        accreditationEvidence: institution.accreditationEvidence,
        lastReviewEvidence: institution.lastReviewEvidence,
      })
      .from(institution)
      .where(and(eq(institution.id, data.id), isNull(institution.deletedAt)))
    if (!row) return null

    const [files, programs] = await Promise.all([
      db
        .select({ kind: evidenceFile.kind, fileName: evidenceFile.fileName })
        .from(evidenceFile)
        .where(and(eq(evidenceFile.institutionId, row.id), eq(evidenceFile.isCurrent, true))),
      db
        .select({
          id: program.id,
          name: program.name,
          level: program.level,
          durationYears: program.durationYears,
          firstAccreditationDate: program.firstAccreditationDate,
          lastRevisionApprovalDate: program.lastRevisionApprovalDate,
          nextReviewDate: program.nextReviewDate,
          status: programStatusSql(program, today),
          evidence1Correct: program.evidence1Correct,
          evidence2Correct: program.evidence2Correct,
          latestComment: sql<string | null>`(
            select ${programComment.body} from ${programComment}
            where ${programComment.programId} = ${program.id} and ${programComment.deletedAt} is null
            order by ${programComment.createdAt} desc limit 1)`,
        })
        .from(program)
        .where(and(eq(program.institutionId, row.id), notDeleted))
        // Records imported together share a timestamp, so group by level, then name.
        .orderBy(asc(program.level), sql`lower(${program.name})`),
    ])

    const fileFor = (kind: EvidenceKind) => files.find((f) => f.kind === kind)?.fileName ?? null
    return {
      ...row,
      accreditationFile: fileFor('institution_accreditation'),
      lastReviewFile: fileFor('institution_last_review'),
      programCount: programs.length,
      overdueCount: programs.filter((p) => p.status === 'overdue').length,
      // The counts are part of the institution record; the program rows need the programs page.
      programs: user.access.programs.view ? programs : null,
    }
  })

export type InstitutionDetail = NonNullable<Awaited<ReturnType<typeof getInstitution>>>
export type ProgramRow = NonNullable<InstitutionDetail['programs']>[number]
