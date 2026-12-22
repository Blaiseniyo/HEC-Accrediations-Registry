import { isValid, parse } from 'date-fns'
import { todayIso } from '@/lib/dates'
import type { EvidenceVerdict } from '@/lib/evidence'
import { institutionSchema } from '@/lib/validation/institutions'
import { programSchema } from '@/lib/validation/programs'
import { type ColumnUse, type ImportField, PROGRAM_FIELDS } from './columns'

// Reads and checks spreadsheet rows (PRD §8). Pure: the caller supplies the cells and what the database
// already holds, so every rule here is unit tested. Nothing is written until every error is fixed.

export type Cell = string | number | boolean | Date | null
export type ImportMode = 'institutions_only' | 'institutions_and_programs'
export type Ownership = 'public' | 'private'

export type ImportSettings = {
  mode: ImportMode
  columns: ColumnUse[]
  /** Duration per level, for rows without a duration column. */
  durations: Record<number, number>
  /** Ownership for new institutions when the file has no Ownership column. */
  defaultOwnership: Ownership | null
}

export type ImportIssue = { row: number; severity: 'error' | 'warning'; message: string }

type Present<T> = Partial<T> // only fields whose column is in the file: existing records keep the others

export type ParsedInstitution = {
  key: string
  row: number
  name: string
  values: Present<{
    acronym: string | null
    ownership: Ownership
    mainCampus: string | null
    accreditationDate: string
    lastReviewDate: string | null
  }>
}

export type ParsedProgram = {
  row: number
  institutionKey: string
  name: string
  level: number
  values: Present<{
    durationYears: number
    firstAccreditationDate: string | null
    lastRevisionApprovalDate: string | null
    evidence1Correct: EvidenceVerdict | null
    evidence2Correct: EvidenceVerdict | null
    revisionSubmitted: boolean | null
    evidenceIssueDetail: string | null
    approvalStatus: 'approved' | 'not_approved'
  }>
  comment: string | null
}

export type ImportCheck = {
  institutions: ParsedInstitution[]
  programs: ParsedProgram[]
  issues: ImportIssue[]
  counts: {
    institutions: number
    programs: number
    evidenceNo: number
    noDates: number
    errors: number
    warnings: number
  }
}

/** Lower-case, single-spaced name: how institutions are matched to existing ones (PRD: upsert by lower(name)). */
export const nameKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase()

const text = (cell: Cell): string => {
  if (cell === null) return ''
  if (cell instanceof Date) return cell.toISOString().slice(0, 10)
  return String(cell).trim().replace(/\s+/g, ' ')
}

/** Excel serial day 1 is 1900-01-01; serial 0 is 1899-12-30 once Excel's 1900 leap-year bug is accounted for. */
const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30)

export type Parsed<T> = { ok: true; value: T } | { ok: false; message: string }

/** Dates come as real dates, Excel serial numbers, ISO text or month/day/year text (the HEC file's format). */
export function parseDate(cell: Cell): Parsed<string | null> {
  let iso: string | null = null
  if (cell === null || (typeof cell === 'string' && cell.trim() === '')) return { ok: true, value: null }
  if (cell instanceof Date) iso = Number.isNaN(cell.getTime()) ? null : cell.toISOString().slice(0, 10)
  else if (typeof cell === 'number' && cell > 0 && cell < 100000)
    iso = new Date(EXCEL_EPOCH_MS + Math.floor(cell) * 86400000).toISOString().slice(0, 10)
  else if (typeof cell === 'string') {
    const value = cell.trim()
    for (const format of ['yyyy-MM-dd', 'M/d/yyyy']) {
      const date = parse(value, format, new Date(2000, 0, 1))
      if (isValid(date) && /^\d{4}-\d{1,2}-\d{1,2}$|^\d{1,2}\/\d{1,2}\/\d{4}$/.test(value)) {
        iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
        break
      }
    }
  }
  if (!iso) return { ok: false, message: `"${text(cell)}" is not a date (use month/day/year)` }
  if (iso > todayIso()) return { ok: false, message: `${iso} is in the future` }
  return { ok: true, value: iso }
}

/** Levels must be a whole number from 6 to 10; the HEC file stores them as 8.0. */
export function parseLevel(cell: Cell): Parsed<number> {
  const value = typeof cell === 'number' ? cell : Number(text(cell))
  if (text(cell) === '') return { ok: false, message: 'Level is missing' }
  if (!Number.isInteger(value) || value < 6 || value > 10)
    return { ok: false, message: `Level "${text(cell)}" is not a whole number from 6 to 10` }
  return { ok: true, value }
}

const verdicts: Record<string, EvidenceVerdict> = {
  yes: 'yes',
  no: 'no',
  'not provided by institution': 'not_provided',
}

export function parseVerdict(cell: Cell): Parsed<EvidenceVerdict | null> {
  const value = text(cell).toLowerCase()
  if (value === '') return { ok: true, value: null }
  const verdict = verdicts[value]
  return verdict
    ? { ok: true, value: verdict }
    : { ok: false, message: `"${text(cell)}" is not Yes, No or Not provided by institution` }
}

export function parseYesNo(cell: Cell): Parsed<boolean | null> {
  const value = text(cell).toLowerCase()
  if (value === '') return { ok: true, value: null }
  if (value === 'yes') return { ok: true, value: true }
  if (value === 'no') return { ok: true, value: false }
  return { ok: false, message: `"${text(cell)}" is not Yes or No` }
}

/** A comment starting with NOT APPROVED marks the program as not approved (PRD §8). */
export const approvalFromComment = (comment: string | null) =>
  comment?.toUpperCase().startsWith('NOT APPROVED') ? 'not_approved' : 'approved'

/** First problem reported by a shared form schema, for the same rules as the forms. */
function schemaProblem(
  schema: { safeParse: (v: unknown) => { success: boolean; error?: { issues: { message: string }[] } } },
  value: unknown,
) {
  const result = schema.safeParse(value)
  return result.success ? null : (result.error?.issues[0]?.message ?? 'Not valid')
}

/**
 * Checks every data row. `rows[i]` is spreadsheet row `firstRow + i`. `existing` holds the name keys of
 * institutions already in the registry, which need no accreditation date or ownership in the file.
 */
export function checkRows(rows: Cell[][], settings: ImportSettings, existing: Set<string>, firstRow = 2): ImportCheck {
  const columnOf = new Map<ImportField, number>()
  settings.columns.forEach((use, index) => {
    if (use !== 'calculated' && use !== 'ignore') columnOf.set(use, index)
  })
  const has = (field: ImportField) => columnOf.has(field)
  const cellOf = (row: Cell[], field: ImportField): Cell => {
    const index = columnOf.get(field)
    return index === undefined ? null : (row[index] ?? null)
  }
  const withPrograms = settings.mode === 'institutions_and_programs'

  const issues: ImportIssue[] = []
  const institutions = new Map<string, ParsedInstitution>()
  const programs: ParsedProgram[] = []
  const programRows = new Map<string, number>()
  let current: ParsedInstitution | undefined

  for (const [index, row] of rows.entries()) {
    const rowNumber = firstRow + index
    if (row.every((cell) => text(cell) === '')) continue // fully empty rows are ignored
    const error = (message: string) => {
      issues.push({ row: rowNumber, severity: 'error', message })
    }
    const warn = (message: string) => {
      issues.push({ row: rowNumber, severity: 'warning', message })
    }
    const read = <T>(field: ImportField, parser: (cell: Cell) => Parsed<T>, label: string): T | undefined => {
      const result = parser(cellOf(row, field))
      if (result.ok) return result.value
      error(`${label}: ${result.message}`)
      return undefined
    }

    function readInstitutionValues(target: ParsedInstitution, cells: Cell[]) {
      const v = target.values
      const set = <K extends keyof ParsedInstitution['values']>(field: K, value: ParsedInstitution['values'][K]) => {
        if (value === undefined || value === null) return
        if (v[field] !== undefined && v[field] !== value)
          warn(
            `${field === 'accreditationDate' ? 'Date of institution accreditation' : 'Institution details'} differ from row ${target.row}; the first value is kept`,
          )
        else v[field] = value
      }
      if (has('accreditationDate'))
        set('accreditationDate', read('accreditationDate', parseDate, 'Date of institution accreditation') ?? undefined)
      if (has('lastReviewDate'))
        set('lastReviewDate', read('lastReviewDate', parseDate, 'Last institutional review date') ?? undefined)
      if (has('acronym') && text(cellOf(cells, 'acronym'))) {
        const parsed = institutionSchema.shape.acronym.safeParse(text(cellOf(cells, 'acronym')))
        if (parsed.success) set('acronym', parsed.data)
        else error(`Acronym: ${parsed.error.issues[0]?.message}`)
      }
      if (has('ownership') && text(cellOf(cells, 'ownership'))) {
        const value = text(cellOf(cells, 'ownership')).toLowerCase()
        if (value === 'public' || value === 'private') set('ownership', value)
        else error(`Ownership: "${text(cellOf(cells, 'ownership'))}" is not Public or Private`)
      }
      if (has('mainCampus') && text(cellOf(cells, 'mainCampus')))
        set('mainCampus', text(cellOf(cells, 'mainCampus')).slice(0, 120))
    }

    // Institution: a name starts a new block; following rows without a name belong to it.
    const name = text(cellOf(row, 'institutionName'))
    if (name) {
      const problem = schemaProblem(institutionSchema.shape.name, name)
      if (problem) error(`Name of the institution: ${problem}`)
      const key = nameKey(name)
      current = institutions.get(key) ?? { key, row: rowNumber, name, values: {} }
      institutions.set(key, current)
      readInstitutionValues(current, row)
    }

    if (!withPrograms) continue
    const programCells = PROGRAM_FIELDS.filter((field) => text(cellOf(row, field)) !== '')
    if (programCells.length === 0) continue // an institution-only row
    if (!current) {
      error('No institution name on this row or above it')
      continue
    }
    const programName = text(cellOf(row, 'programName'))
    if (!programName) {
      error('Program name is missing')
      continue
    }
    const nameProblem = schemaProblem(programSchema.shape.name, programName)
    if (nameProblem) error(`Program name: ${nameProblem}`)
    const level = read('level', parseLevel, 'Level')
    if (level === undefined) continue

    const duplicateKey = `${current.key}|${nameKey(programName)}|${level}`
    const earlier = programRows.get(duplicateKey)
    if (earlier) {
      error(`Same program and level as row ${earlier}`)
      continue
    }
    programRows.set(duplicateKey, rowNumber)

    const program: ParsedProgram = {
      row: rowNumber,
      institutionKey: current.key,
      name: programName,
      level,
      values: {},
      comment: null,
    }
    const v = program.values
    const durationCell = text(cellOf(row, 'durationYears'))
    if (durationCell) {
      const years = Number(durationCell)
      if (Number.isInteger(years) && years >= 1 && years <= 10) v.durationYears = years
      else error(`Program duration: "${durationCell}" is not a whole number from 1 to 10`)
    } else {
      const years = settings.durations[level]
      if (years === undefined) error(`Choose a default duration for level ${level}`)
      else v.durationYears = years
    }
    if (has('firstAccreditationDate'))
      v.firstAccreditationDate = read('firstAccreditationDate', parseDate, 'First accreditation date')
    if (has('lastRevisionApprovalDate'))
      v.lastRevisionApprovalDate = read('lastRevisionApprovalDate', parseDate, 'Last date of revision approval')
    if (has('evidence1Correct')) v.evidence1Correct = read('evidence1Correct', parseVerdict, 'Evidence 1 correct?')
    if (has('evidence2Correct')) v.evidence2Correct = read('evidence2Correct', parseVerdict, 'Evidence 2 correct?')
    if (has('revisionSubmitted'))
      v.revisionSubmitted = read('revisionSubmitted', parseYesNo, 'Revision submitted / scheduled')
    if (has('evidenceIssueDetail'))
      v.evidenceIssueDetail = text(cellOf(row, 'evidenceIssueDetail')).slice(0, 1000) || null
    if (has('comment')) {
      program.comment = text(cellOf(row, 'comment')).slice(0, 2000) || null
      v.approvalStatus = approvalFromComment(program.comment)
    }

    const first = v.firstAccreditationDate
    const revised = v.lastRevisionApprovalDate
    if (first && revised && revised < first) error('The revision approval is before the first accreditation')
    if (!first && !revised) warn('No dates: the program is imported without a next review date')
    if (v.evidence1Correct === 'no' || v.evidence2Correct === 'no') warn('Evidence answered No')
    programs.push(program)
  }

  // Rules that need the whole institution: new ones must be complete.
  for (const institution of institutions.values()) {
    if (existing.has(institution.key)) continue
    const error = (message: string) => {
      issues.push({ row: institution.row, severity: 'error', message })
    }
    if (!institution.values.accreditationDate)
      error(`${institution.name} is new and has no date of institution accreditation`)
    if (!institution.values.ownership) {
      if (settings.defaultOwnership) institution.values.ownership = settings.defaultOwnership
      else error(`${institution.name} is new: choose its ownership`)
    }
    const { accreditationDate, lastReviewDate } = institution.values
    if (accreditationDate && lastReviewDate && lastReviewDate < accreditationDate)
      error('The last institutional review is before the accreditation date')
  }

  issues.sort((a, b) => a.row - b.row || (a.severity === b.severity ? 0 : a.severity === 'error' ? -1 : 1))
  const errors = issues.filter((issue) => issue.severity === 'error').length
  return {
    institutions: [...institutions.values()],
    programs,
    issues,
    counts: {
      institutions: institutions.size,
      programs: programs.length,
      evidenceNo: programs.filter((p) => p.values.evidence1Correct === 'no' || p.values.evidence2Correct === 'no')
        .length,
      noDates: programs.filter((p) => !p.values.firstAccreditationDate && !p.values.lastRevisionApprovalDate).length,
      errors,
      warnings: issues.length - errors,
    },
  }
}
