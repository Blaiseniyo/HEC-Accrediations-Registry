import { createServerFn } from '@tanstack/react-start'
import { and, asc, count, eq, isNull, sql } from 'drizzle-orm'
import { db } from '@/db'
import { created, diff, writeAudit } from '@/db/audit'
import { uniqueViolation } from '@/db/errors'
import { loadHistory } from '@/db/history'
import { evidenceFile, institution, program, programComment } from '@/db/schema'
import { requirePage } from '@/lib/access'
import { type ActionResult, refuse } from '@/lib/action-result'
import { todayIso } from '@/lib/dates'
import type { EvidenceKind } from '@/lib/evidence'
import { dueStatusSql, programStatusSql } from '@/lib/review'
import { validated } from '@/lib/validate'
import { type InstitutionInput, institutionSchema, updateInstitutionSchema } from '@/lib/validation/institutions'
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
        .select({ id: evidenceFile.id, kind: evidenceFile.kind, fileName: evidenceFile.fileName })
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

    const fileFor = (kind: EvidenceKind) => files.find((f) => f.kind === kind) ?? null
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

type InstitutionField = keyof InstitutionInput
export type InstitutionResult<T = object> = ActionResult<T, InstitutionField>

/** Unique indexes on name and acronym, shown as field errors. */
function duplicateRefusal(error: unknown) {
  const constraint = uniqueViolation(error)
  if (constraint === 'institutions_acronym_unique')
    return refuse<InstitutionField>('Another institution already uses this acronym.', 'acronym')
  if (constraint !== null) return refuse<InstitutionField>('An institution with this name already exists.', 'name')
  return null
}

const notRemoved = (id: string) => and(eq(institution.id, id), isNull(institution.deletedAt))

export const createInstitution = createServerFn({ method: 'POST' })
  .validator(validated(institutionSchema))
  .handler(async ({ data }): Promise<InstitutionResult<{ id: string }>> => {
    const actor = await requirePage('institutions', 'edit')
    try {
      const id = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(institution)
          .values({ ...data, createdBy: actor.id, updatedBy: actor.id })
          .returning({ id: institution.id })
        if (!row) throw new Error('Insert returned no row')
        await writeAudit(tx, {
          entityType: 'institution',
          entityId: row.id,
          action: 'create',
          changes: created(data),
          actorId: actor.id,
        })
        return row.id
      })
      return { ok: true, id }
    } catch (error) {
      const refusal = duplicateRefusal(error)
      if (refusal) return refusal
      throw error
    }
  })

export const updateInstitution = createServerFn({ method: 'POST' })
  .validator(validated(updateInstitutionSchema))
  .handler(async ({ data: { id, ...data } }): Promise<InstitutionResult> => {
    const actor = await requirePage('institutions', 'edit')
    try {
      return await db.transaction(async (tx) => {
        const [before] = await tx
          .select({
            name: institution.name,
            acronym: institution.acronym,
            ownership: institution.ownership,
            mainCampus: institution.mainCampus,
            accreditationDate: institution.accreditationDate,
            lastReviewDate: institution.lastReviewDate,
            accreditationEvidence: institution.accreditationEvidence,
            lastReviewEvidence: institution.lastReviewEvidence,
          })
          .from(institution)
          .where(notRemoved(id))
          .for('update')
        if (!before) return refuse<InstitutionField>('This institution has been removed.')
        const changes = diff(before, data)
        if (Object.keys(changes).length === 0) return { ok: true }
        await tx
          .update(institution)
          .set({ ...data, updatedBy: actor.id, updatedAt: new Date() })
          .where(eq(institution.id, id))
        await writeAudit(tx, { entityType: 'institution', entityId: id, action: 'update', changes, actorId: actor.id })
        return { ok: true } as const
      })
    } catch (error) {
      const refusal = duplicateRefusal(error)
      if (refusal) return refusal
      throw error
    }
  })

/** Soft delete; refused while the institution still has programs (PRD §5). */
export const removeInstitution = createServerFn({ method: 'POST' })
  .validator(validated(recordIdSchema))
  .handler(async ({ data }): Promise<InstitutionResult> => {
    const actor = await requirePage('institutions', 'edit')
    return db.transaction(async (tx) => {
      const [row] = await tx.select({ id: institution.id }).from(institution).where(notRemoved(data.id)).for('update')
      if (!row) return refuse<InstitutionField>('This institution has already been removed.')
      const [programs] = await tx
        .select({ total: count() })
        .from(program)
        .where(and(eq(program.institutionId, data.id), isNull(program.deletedAt)))
      const total = programs?.total ?? 0
      if (total > 0)
        return refuse<InstitutionField>(
          `This institution still has ${total} ${total === 1 ? 'program' : 'programs'}. Remove them first.`,
        )
      await tx
        .update(institution)
        .set({ deletedAt: new Date(), updatedBy: actor.id })
        .where(eq(institution.id, data.id))
      await writeAudit(tx, { entityType: 'institution', entityId: data.id, action: 'delete', actorId: actor.id })
      return { ok: true } as const
    })
  })

export const getInstitutionHistory = createServerFn({ method: 'GET' })
  .validator(validated(recordIdSchema))
  .handler(async ({ data }) => {
    await requirePage('institutions', 'view')
    return loadHistory('institution', data.id)
  })
