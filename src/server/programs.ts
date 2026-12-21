import { createServerFn } from '@tanstack/react-start'
import { and, asc, eq, isNull, sql } from 'drizzle-orm'
import { db, type Tx } from '@/db'
import { created, diff, writeAudit } from '@/db/audit'
import { uniqueViolation } from '@/db/errors'
import { loadHistory } from '@/db/history'
import { evidenceFile, institution, program, qualificationLevel } from '@/db/schema'
import { requirePage } from '@/lib/access'
import { type ActionResult, refuse } from '@/lib/action-result'
import { todayIso } from '@/lib/dates'
import type { EvidenceKind } from '@/lib/evidence'
import { programStatusSql } from '@/lib/review'
import { validated } from '@/lib/validate'
import { type ProgramInput, programSchema, updateProgramSchema } from '@/lib/validation/programs'
import { recordIdSchema } from '@/lib/validation/registry'

const live = (id: string) => and(eq(program.id, id), isNull(program.deletedAt))

/** One program with its institution, level name, status and current evidence files. Null when missing or removed. */
export const getProgram = createServerFn({ method: 'GET' })
  .validator(validated(recordIdSchema))
  .handler(async ({ data }) => {
    await requirePage('programs', 'view')
    const [row] = await db
      .select({
        id: program.id,
        name: program.name,
        level: program.level,
        levelName: qualificationLevel.name,
        durationYears: program.durationYears,
        firstAccreditationDate: program.firstAccreditationDate,
        lastRevisionApprovalDate: program.lastRevisionApprovalDate,
        nextReviewDate: program.nextReviewDate,
        status: programStatusSql(program, todayIso()),
        approvalStatus: program.approvalStatus,
        revisionSubmitted: program.revisionSubmitted,
        evidence1Correct: program.evidence1Correct,
        evidence2Correct: program.evidence2Correct,
        evidenceIssueDetail: program.evidenceIssueDetail,
        institution: { id: institution.id, name: institution.name, acronym: institution.acronym },
      })
      .from(program)
      .innerJoin(institution, eq(institution.id, program.institutionId))
      .innerJoin(qualificationLevel, eq(qualificationLevel.level, program.level))
      .where(and(live(data.id), isNull(institution.deletedAt)))
    if (!row) return null
    const files = await db
      .select({ id: evidenceFile.id, kind: evidenceFile.kind, fileName: evidenceFile.fileName })
      .from(evidenceFile)
      .where(and(eq(evidenceFile.programId, row.id), eq(evidenceFile.isCurrent, true)))
    const fileFor = (kind: EvidenceKind) => files.find((f) => f.kind === kind) ?? null
    return { ...row, evidence1File: fileFor('program_evidence_1'), evidence2File: fileFor('program_evidence_2') }
  })

export type ProgramDetail = NonNullable<Awaited<ReturnType<typeof getProgram>>>

/** Choices for the program form: institutions and RQF levels with their default durations. */
export const getProgramFormOptions = createServerFn({ method: 'GET' }).handler(async () => {
  await requirePage('programs', 'edit')
  const [institutions, levels] = await Promise.all([
    db
      .select({ id: institution.id, name: institution.name, acronym: institution.acronym })
      .from(institution)
      .where(isNull(institution.deletedAt))
      .orderBy(sql`lower(${institution.name})`),
    db.select().from(qualificationLevel).orderBy(asc(qualificationLevel.level)),
  ])
  return {
    institutions,
    levels: levels.map(({ level, name, defaultDurationYears }) => ({ level, name, defaultDurationYears })),
  }
})

type ProgramField = keyof ProgramInput
export type ProgramResult<T = object> = ActionResult<T, ProgramField>

function duplicateRefusal(error: unknown) {
  if (uniqueViolation(error) === null) return null
  return refuse<ProgramField>('This institution already has a program with this name at this level.', 'name')
}

async function institutionIsLive(tx: Tx, id: string) {
  const [row] = await tx
    .select({ id: institution.id })
    .from(institution)
    .where(and(eq(institution.id, id), isNull(institution.deletedAt)))
  return Boolean(row)
}

const noInstitution = () =>
  refuse<ProgramField>('This institution does not exist or has been removed.', 'institutionId')

export const createProgram = createServerFn({ method: 'POST' })
  .validator(validated(programSchema))
  .handler(async ({ data }): Promise<ProgramResult<{ id: string }>> => {
    const actor = await requirePage('programs', 'edit')
    try {
      return await db.transaction(async (tx) => {
        if (!(await institutionIsLive(tx, data.institutionId))) return noInstitution()
        const [row] = await tx
          .insert(program)
          .values({ ...data, createdBy: actor.id, updatedBy: actor.id })
          .returning({ id: program.id })
        if (!row) throw new Error('Insert returned no row')
        await writeAudit(tx, {
          entityType: 'program',
          entityId: row.id,
          action: 'create',
          changes: created(data),
          actorId: actor.id,
        })
        return { ok: true, id: row.id } as const
      })
    } catch (error) {
      const refusal = duplicateRefusal(error)
      if (refusal) return refusal
      throw error
    }
  })

export const updateProgram = createServerFn({ method: 'POST' })
  .validator(validated(updateProgramSchema))
  .handler(async ({ data: { id, ...data } }): Promise<ProgramResult> => {
    const actor = await requirePage('programs', 'edit')
    try {
      return await db.transaction(async (tx) => {
        const [before] = await tx
          .select({
            institutionId: program.institutionId,
            name: program.name,
            level: program.level,
            durationYears: program.durationYears,
            firstAccreditationDate: program.firstAccreditationDate,
            lastRevisionApprovalDate: program.lastRevisionApprovalDate,
            approvalStatus: program.approvalStatus,
            revisionSubmitted: program.revisionSubmitted,
            evidence1Correct: program.evidence1Correct,
            evidence2Correct: program.evidence2Correct,
            evidenceIssueDetail: program.evidenceIssueDetail,
          })
          .from(program)
          .where(live(id))
          .for('update')
        if (!before) return refuse<ProgramField>('This program has been removed.')
        if (data.institutionId !== before.institutionId && !(await institutionIsLive(tx, data.institutionId)))
          return noInstitution()
        const changes = diff(before, data)
        if (Object.keys(changes).length === 0) return { ok: true } as const
        await tx
          .update(program)
          .set({ ...data, updatedBy: actor.id, updatedAt: new Date() })
          .where(eq(program.id, id))
        await writeAudit(tx, { entityType: 'program', entityId: id, action: 'update', changes, actorId: actor.id })
        return { ok: true } as const
      })
    } catch (error) {
      const refusal = duplicateRefusal(error)
      if (refusal) return refusal
      throw error
    }
  })

/** Soft delete. Returns the institution so the page can go back to it. */
export const removeProgram = createServerFn({ method: 'POST' })
  .validator(validated(recordIdSchema))
  .handler(async ({ data }): Promise<ProgramResult<{ institutionId: string }>> => {
    const actor = await requirePage('programs', 'edit')
    return db.transaction(async (tx) => {
      const [row] = await tx
        .update(program)
        .set({ deletedAt: new Date(), updatedBy: actor.id })
        .where(live(data.id))
        .returning({ institutionId: program.institutionId })
      if (!row) return refuse<ProgramField>('This program has already been removed.')
      await writeAudit(tx, { entityType: 'program', entityId: data.id, action: 'delete', actorId: actor.id })
      return { ok: true, institutionId: row.institutionId } as const
    })
  })

export const getProgramHistory = createServerFn({ method: 'GET' })
  .validator(validated(recordIdSchema))
  .handler(async ({ data }) => {
    await requirePage('programs', 'view')
    return loadHistory('program', data.id)
  })
