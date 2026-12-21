import { addYears, parseISO } from 'date-fns'
import { type SQL, type SQLWrapper, sql } from 'drizzle-orm'
import { type IsoDate, toIsoDate } from '@/lib/dates'

// Review dates and review status (PRD §5). The ONLY place for these rules: the database's
// generated columns and the SQL status below are built from the same constants and tested
// against the TypeScript functions.

/** A program is reviewed (duration + 2) years after its basis date. */
export const PROGRAM_REVIEW_EXTRA_YEARS = 2
/** An institution is reviewed 7 years after its last review, or its accreditation. */
export const INSTITUTION_REVIEW_YEARS = 7

export const REVIEW_STATUSES = ['not_approved', 'no_date', 'overdue', 'due_soon', 'not_yet_due'] as const
export type ReviewStatus = (typeof REVIEW_STATUSES)[number]
export type DueStatus = Exclude<ReviewStatus, 'not_approved'>

export const reviewStatusLabels: Record<ReviewStatus, string> = {
  not_approved: 'Not approved',
  no_date: 'No date provided',
  overdue: 'Overdue',
  due_soon: 'Due within 12 months',
  not_yet_due: 'Not yet due',
}

/** Calendar years: 29 Feb rolls back to 28 Feb in a non-leap year, as Postgres does. */
export function addYearsIso(date: IsoDate, years: number): IsoDate {
  return toIsoDate(addYears(parseISO(date), years))
}

type ProgramDates = {
  firstAccreditationDate: IsoDate | null
  lastRevisionApprovalDate: IsoDate | null
  durationYears: number
}

/** The last revision approval if any, otherwise the first accreditation. */
export function programBasisDate(program: ProgramDates): IsoDate | null {
  return program.lastRevisionApprovalDate ?? program.firstAccreditationDate
}

export function programNextReview(program: ProgramDates): IsoDate | null {
  const basis = programBasisDate(program)
  return basis ? addYearsIso(basis, program.durationYears + PROGRAM_REVIEW_EXTRA_YEARS) : null
}

export function institutionNextReview(institution: {
  accreditationDate: IsoDate
  lastReviewDate: IsoDate | null
}): IsoDate {
  return addYearsIso(institution.lastReviewDate ?? institution.accreditationDate, INSTITUTION_REVIEW_YEARS)
}

/** Overdue before today; due within 12 months from today up to (not including) the same day next year. */
export function dueStatus(nextReview: IsoDate | null, today: IsoDate): DueStatus {
  if (!nextReview) return 'no_date'
  if (nextReview < today) return 'overdue' // ISO dates compare correctly as strings
  if (nextReview < addYearsIso(today, 1)) return 'due_soon'
  return 'not_yet_due'
}

export function programStatus(
  program: ProgramDates & { approvalStatus: 'approved' | 'not_approved' },
  today: IsoDate,
): ReviewStatus {
  if (program.approvalStatus === 'not_approved') return 'not_approved'
  return dueStatus(programNextReview(program), today)
}

// --- SQL, for filtering and counting in the database ---

/** Postgres expression for a generated next-review column (see src/db/schema/registry.ts). */
export const programNextReviewSql = sql.raw(
  `(coalesce(last_revision_approval_date, first_accreditation_date) + make_interval(years => duration_years + ${PROGRAM_REVIEW_EXTRA_YEARS}))::date`,
)
export const institutionNextReviewSql = sql.raw(
  `(coalesce(last_review_date, accreditation_date) + make_interval(years => ${INSTITUTION_REVIEW_YEARS}))::date`,
)

/** Same rule as dueStatus(), for a next-review column. */
export function dueStatusSql(nextReview: SQLWrapper, today: IsoDate): SQL<DueStatus> {
  return sql<DueStatus>`case
    when ${nextReview} is null then 'no_date'
    when ${nextReview} < ${today}::date then 'overdue'
    when ${nextReview} < (${today}::date + interval '1 year')::date then 'due_soon'
    else 'not_yet_due' end`
}

/** Same rule as programStatus(), for the programs table's columns. */
export function programStatusSql(
  columns: { approvalStatus: SQLWrapper; nextReviewDate: SQLWrapper },
  today: IsoDate,
): SQL<ReviewStatus> {
  return sql<ReviewStatus>`case when ${columns.approvalStatus} = 'not_approved' then 'not_approved'
    else ${dueStatusSql(columns.nextReviewDate, today)} end`
}
