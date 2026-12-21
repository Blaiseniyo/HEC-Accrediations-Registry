import { randomUUID } from 'node:crypto'
import { createServerFn } from '@tanstack/react-start'
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db, type Tx } from '@/db'
import { created, diff, writeAudit } from '@/db/audit'
import { uniqueViolation } from '@/db/errors'
import { importBatch, institution, program, programComment, qualificationLevel, user } from '@/db/schema'
import { requirePage } from '@/lib/access'
import { type ActionResult, refuse } from '@/lib/action-result'
import { checkRows, type ImportCheck, type ImportSettings, nameKey } from '@/lib/import/check'
import { matchColumns, TEMPLATES } from '@/lib/import/columns'
import {
  buildTemplate,
  IMPORT_MAX_BYTES,
  importFileType,
  readSheet,
  type Sheet,
  SheetTooLargeError,
} from '@/lib/import/workbook'
import { objectSize, presignUpload, readObject } from '@/lib/storage'
import { validated } from '@/lib/validate'
import { importFileSchema, importRunSchema, importStartSchema } from '@/lib/validation/import'

// Import data (PRD §8): upload the file to storage, read and match its columns, check every row, then
// write everything in one transaction. Each step re-reads the stored file; nothing from the browser is trusted.

const contentTypes = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv',
} as const

const objectKeyFor = (batchId: string, type: 'xlsx' | 'csv') => `imports/${batchId}/original.${type}`

export const startImport = createServerFn({ method: 'POST' })
  .validator(validated(importStartSchema))
  .handler(async ({ data }): Promise<ActionResult<{ batchId: string; url: string; contentType: string }>> => {
    await requirePage('import', 'edit')
    const type = importFileType(data.fileName)
    if (!type) return refuse('Choose an .xlsx or .csv file.')
    const batchId = randomUUID()
    const url = await presignUpload(objectKeyFor(batchId, type), contentTypes[type], data.sizeBytes)
    return { ok: true, batchId, url, contentType: contentTypes[type] }
  })

// The last few parsed files, so changing a column match does not re-read the workbook each time.
const sheetCache = new Map<string, Sheet>()

async function loadSheet(batchId: string, fileName: string): Promise<Sheet | string> {
  const type = importFileType(fileName)
  if (!type) return 'Choose an .xlsx or .csv file.'
  const key = objectKeyFor(batchId, type)
  const cached = sheetCache.get(key)
  if (cached) return cached
  const size = await objectSize(key)
  if (size === null) return 'The upload did not finish. Choose the file again.'
  if (size > IMPORT_MAX_BYTES) return 'This file is larger than 10 MB.'
  let sheet: Sheet
  try {
    sheet = await readSheet(await readObject(key), type)
  } catch (error) {
    if (error instanceof SheetTooLargeError) return error.message
    return 'This file could not be read. Save it again as .xlsx or .csv and retry.'
  }
  sheetCache.set(key, sheet)
  if (sheetCache.size > 5) sheetCache.delete(sheetCache.keys().next().value ?? '')
  return sheet
}

async function existingInstitutionKeys(): Promise<Set<string>> {
  const rows = await db.select({ name: institution.name }).from(institution).where(isNull(institution.deletedAt))
  return new Set(rows.map((row) => nameKey(row.name)))
}

export type ImportFileSummary = {
  sheetCount: number
  headers: string[]
  columns: ReturnType<typeof matchColumns>
  levels: { level: number; name: string; defaultDurationYears: number }[]
}

/** Reads the uploaded file: headers with suggested matches, and the levels found (for default durations). */
export const readImport = createServerFn({ method: 'POST' })
  .validator(validated(importFileSchema))
  .handler(async ({ data }): Promise<ActionResult<ImportFileSummary>> => {
    await requirePage('import', 'edit')
    const sheet = await loadSheet(data.batchId, data.fileName)
    if (typeof sheet === 'string') return refuse(sheet)
    if (sheet.headers.length === 0) return refuse('The first sheet has no header row.')
    const columns = matchColumns(sheet.headers)
    const levelColumn = columns.indexOf('level')
    const found = new Set<number>()
    if (levelColumn !== -1)
      for (const row of sheet.rows) {
        const level = Number(row[levelColumn])
        if (Number.isInteger(level)) found.add(level)
      }
    const levels = await db
      .select({
        level: qualificationLevel.level,
        name: qualificationLevel.name,
        defaultDurationYears: qualificationLevel.defaultDurationYears,
      })
      .from(qualificationLevel)
      .orderBy(qualificationLevel.level)
    return {
      ok: true,
      sheetCount: sheet.sheetCount,
      headers: sheet.headers,
      columns,
      levels: levels.filter((l) => found.has(l.level)),
    }
  })

export type ImportCheckSummary = {
  counts: ImportCheck['counts']
  issues: ImportCheck['issues']
  newInstitutions: number
  /** True when some institution is new and the file has no Ownership column: the screen asks for one. */
  needsOwnership: boolean
}

async function runCheck(batchId: string, fileName: string, settings: ImportSettings) {
  const sheet = await loadSheet(batchId, fileName)
  if (typeof sheet === 'string') return sheet
  const existing = await existingInstitutionKeys()
  const check = checkRows(sheet.rows, settings, existing, sheet.firstDataRow)
  return { check, existing }
}

export const checkImport = createServerFn({ method: 'POST' })
  .validator(validated(importRunSchema))
  .handler(async ({ data }): Promise<ActionResult<ImportCheckSummary>> => {
    await requirePage('import', 'edit')
    const result = await runCheck(data.batchId, data.fileName, data.settings)
    if (typeof result === 'string') return refuse(result)
    const { check, existing } = result
    const newInstitutions = check.institutions.filter((i) => !existing.has(i.key)).length
    return {
      ok: true,
      counts: check.counts,
      issues: check.issues.slice(0, 500),
      newInstitutions,
      needsOwnership: newInstitutions > 0 && !data.settings.columns.includes('ownership'),
    }
  })

export type ImportResult = {
  institutions: { id: string; name: string; created: boolean }[]
  programsCreated: number
  programsUpdated: number
}

/** Writes the whole file in one transaction: a failure anywhere leaves the registry unchanged. */
export const commitImport = createServerFn({ method: 'POST' })
  .validator(validated(importRunSchema))
  .handler(async ({ data }): Promise<ActionResult<ImportResult>> => {
    const actor = await requirePage('import', 'edit')
    const type = importFileType(data.fileName)
    if (!type) return refuse('Choose an .xlsx or .csv file.')
    const [previous] = await db
      .select({ status: importBatch.status })
      .from(importBatch)
      .where(eq(importBatch.id, data.batchId))
    if (previous?.status === 'committed') return refuse('This file has already been imported.')

    const result = await runCheck(data.batchId, data.fileName, data.settings)
    if (typeof result === 'string') return refuse(result)
    const { check } = result
    if (check.counts.errors > 0) return refuse('Fix the errors listed in Check rows before importing.')

    const batch = {
      id: data.batchId,
      fileName: data.fileName,
      objectKey: objectKeyFor(data.batchId, type),
      mode: data.settings.mode,
      createdBy: actor.id,
    }
    try {
      return await db.transaction(async (tx) => {
        await tx.insert(importBatch).values({ ...batch, status: 'committed', summary: check.counts })
        const outcome = await writeImport(tx, check, batch.id, data.fileName, actor.id)
        return { ok: true, ...outcome } as const
      })
    } catch (error) {
      const reason =
        uniqueViolation(error) === 'institutions_acronym_unique'
          ? 'An acronym in the file is already used by another institution.'
          : 'The registry refused a row.'
      await db
        .insert(importBatch)
        .values({ ...batch, status: 'failed', summary: { ...check.counts, failure: reason } })
        .onConflictDoNothing()
      if (reason === 'The registry refused a row.') console.error('Import failed', error)
      return refuse(`${reason} Nothing was imported.`)
    }
  })

async function writeImport(tx: Tx, check: ImportCheck, batchId: string, fileName: string, actorId: string) {
  const importFile = { from: null, to: fileName }
  const audit = (
    entityType: 'institution' | 'program' | 'comment',
    entityId: string,
    changes: Record<string, { from: unknown; to: unknown }>,
  ) => writeAudit(tx, { entityType, entityId, action: 'import', changes: { ...changes, importFile }, actorId })

  // Load every matching record once (instead of one query per row), locked until the import commits.
  const keys = check.institutions.map((i) => i.key)
  const existingInstitutions = keys.length
    ? await tx
        .select()
        .from(institution)
        .where(and(isNull(institution.deletedAt), inArray(sql`lower(${institution.name})`, keys)))
        .for('update')
    : []
  const institutionByKey = new Map(existingInstitutions.map((row) => [nameKey(row.name), row]))

  const institutionIds = new Map<string, string>()
  const institutions: ImportResult['institutions'] = []
  for (const parsed of check.institutions) {
    const found = institutionByKey.get(parsed.key)
    if (found) {
      const before = Object.fromEntries(Object.keys(parsed.values).map((k) => [k, found[k as keyof typeof found]]))
      const changes = diff(before, parsed.values)
      if (Object.keys(changes).length > 0) {
        await tx
          .update(institution)
          .set({ ...parsed.values, updatedBy: actorId, importBatchId: batchId })
          .where(eq(institution.id, found.id))
        await audit('institution', found.id, changes)
      }
      institutionIds.set(parsed.key, found.id)
      institutions.push({ id: found.id, name: found.name, created: false })
    } else {
      const { ownership, accreditationDate } = parsed.values
      if (!ownership || !accreditationDate) throw new Error(`Checked institution is incomplete: ${parsed.name}`)
      const values = { ...parsed.values, ownership, accreditationDate, name: parsed.name }
      const [row] = await tx
        .insert(institution)
        .values({ ...values, createdBy: actorId, updatedBy: actorId, importBatchId: batchId })
        .returning({ id: institution.id })
      if (!row) throw new Error('Insert returned no row')
      await audit('institution', row.id, created(values))
      institutionIds.set(parsed.key, row.id)
      institutions.push({ id: row.id, name: parsed.name, created: true })
    }
  }

  const ids = [...institutionIds.values()]
  const existingPrograms = ids.length
    ? await tx
        .select()
        .from(program)
        .where(and(isNull(program.deletedAt), inArray(program.institutionId, ids)))
        .for('update')
    : []
  const programKey = (institutionId: string, name: string, level: number) =>
    `${institutionId}|${nameKey(name)}|${level}`
  const programByKey = new Map(existingPrograms.map((row) => [programKey(row.institutionId, row.name, row.level), row]))

  let programsCreated = 0
  let programsUpdated = 0
  for (const parsed of check.programs) {
    const institutionId = institutionIds.get(parsed.institutionKey)
    if (!institutionId) throw new Error(`No institution for row ${parsed.row}`)
    const found = programByKey.get(programKey(institutionId, parsed.name, parsed.level))
    let programId: string
    if (found) {
      programId = found.id
      const before = Object.fromEntries(Object.keys(parsed.values).map((k) => [k, found[k as keyof typeof found]]))
      const changes = diff(before, parsed.values)
      if (Object.keys(changes).length > 0) {
        await tx
          .update(program)
          .set({ ...parsed.values, updatedBy: actorId, importBatchId: batchId })
          .where(eq(program.id, found.id))
        await audit('program', found.id, changes)
        programsUpdated++
      }
    } else {
      const { durationYears } = parsed.values
      if (durationYears === undefined) throw new Error(`Checked program has no duration: row ${parsed.row}`)
      const values = { ...parsed.values, durationYears, institutionId, name: parsed.name, level: parsed.level }
      const [row] = await tx
        .insert(program)
        .values({ ...values, createdBy: actorId, updatedBy: actorId, importBatchId: batchId })
        .returning({ id: program.id })
      if (!row) throw new Error('Insert returned no row')
      await audit('program', row.id, created(values))
      programId = row.id
      programsCreated++
    }

    // Re-importing the same file must not repeat its comments.
    if (parsed.comment) {
      const [same] = await tx
        .select({ id: programComment.id })
        .from(programComment)
        .where(
          and(
            eq(programComment.programId, programId),
            eq(programComment.source, 'import'),
            eq(programComment.body, parsed.comment),
            isNull(programComment.deletedAt),
          ),
        )
      if (!same) {
        const [comment] = await tx
          .insert(programComment)
          .values({ programId, body: parsed.comment, source: 'import', authorId: null })
          .returning({ id: programComment.id })
        if (comment) await audit('comment', comment.id, created({ programId, body: parsed.comment }))
      }
    }
  }
  return { institutions, programsCreated, programsUpdated }
}

export type ImportBatchRow = {
  id: string
  fileName: string
  mode: 'institutions_only' | 'institutions_and_programs'
  status: 'validated' | 'committed' | 'failed'
  institutions: number
  programs: number
  byName: string | null
  createdAt: Date
}

/** Past imports, for anyone who can view the Import page. */
export const listImports = createServerFn({ method: 'GET' }).handler(async (): Promise<ImportBatchRow[]> => {
  await requirePage('import', 'view')
  const rows = await db
    .select({
      id: importBatch.id,
      fileName: importBatch.fileName,
      mode: importBatch.mode,
      status: importBatch.status,
      summary: importBatch.summary,
      byName: user.name,
      createdAt: importBatch.createdAt,
    })
    .from(importBatch)
    .leftJoin(user, eq(user.id, importBatch.createdBy))
    .orderBy(desc(importBatch.createdAt))
    .limit(20)
  return rows.map(({ summary, ...row }) => {
    const counts = summary as Partial<ImportCheck['counts']>
    return { ...row, institutions: counts.institutions ?? 0, programs: counts.programs ?? 0 }
  })
})

/** The Institutions or Programs template as base64 .xlsx (server functions return JSON). */
export const downloadTemplate = createServerFn({ method: 'POST' })
  .validator(validated(z.object({ kind: z.enum(['institutions', 'programs']) })))
  .handler(async ({ data }): Promise<string> => {
    await requirePage('import', 'view')
    return Buffer.from(await buildTemplate(TEMPLATES[data.kind])).toString('base64')
  })
