import { createServerFn } from '@tanstack/react-start'
import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm'
import ExcelJS from 'exceljs'
import { db } from '@/db'
import { institution, program, qualificationLevel } from '@/db/schema'
import { requirePage } from '@/lib/access'
import { formatDate, type IsoDate, todayIso } from '@/lib/dates'
import {
  type DueStatus,
  dueStatusSql,
  programStatusSql,
  REVIEW_STATUSES,
  type ReviewStatus,
  reviewStatusLabels,
} from '@/lib/review'

// The Overview (design 1.2). Every figure is a SQL aggregate: no program rows are loaded.

const liveProgram = and(isNull(program.deletedAt), isNull(institution.deletedAt))
const hasEvidenceIssue = sql`(${program.evidence1Correct} in ('no', 'not_provided') or ${program.evidence2Correct} in ('no', 'not_provided'))`

export type OverviewInstitution = {
  id: string
  name: string
  acronym: string | null
  ownership: 'public' | 'private'
  mainCampus: string | null
  programCount: number
  overdueCount: number
  evidenceIssues: number
  nextReviewDate: IsoDate | null
  reviewStatus: DueStatus
}

export type Overview = {
  today: IsoDate
  institutions: number
  institutionsOverdue: number
  programs: number
  bachelorsHonours: number
  programsOverdue: number
  evidenceIssues: number
  byStatus: Record<ReviewStatus, number>
  byLevel: { level: number; name: string; count: number }[]
  table: OverviewInstitution[]
}

async function loadOverview(tableLimit: number | null): Promise<Overview> {
  const today = todayIso()
  const status = programStatusSql(program, today)

  const institutionTable = db
    .select({
      id: institution.id,
      name: institution.name,
      acronym: institution.acronym,
      ownership: institution.ownership,
      mainCampus: institution.mainCampus,
      programCount: sql<number>`count(${program.id})::int`,
      overdueCount: sql<number>`(count(${program.id}) filter (where ${status} = 'overdue'))::int`,
      evidenceIssues: sql<number>`(count(${program.id}) filter (where ${hasEvidenceIssue}))::int`,
      nextReviewDate: institution.nextReviewDate,
      reviewStatus: dueStatusSql(institution.nextReviewDate, today),
    })
    .from(institution)
    .leftJoin(program, and(eq(program.institutionId, institution.id), isNull(program.deletedAt)))
    .where(isNull(institution.deletedAt))
    .groupBy(institution.id)
    .orderBy(desc(sql`count(${program.id}) filter (where ${status} = 'overdue')`), asc(sql`lower(${institution.name})`))

  const [[institutionTotals], statusRows, levelRows, [programTotals], table] = await Promise.all([
    db
      .select({
        total: sql<number>`count(*)::int`,
        overdue: sql<number>`(count(*) filter (where ${institution.nextReviewDate} < ${today}::date))::int`,
      })
      .from(institution)
      .where(isNull(institution.deletedAt)),
    db
      .select({ status, count: sql<number>`count(*)::int` })
      .from(program)
      .innerJoin(institution, eq(institution.id, program.institutionId))
      .where(liveProgram)
      // By position: repeating the expression would bind new date parameters, which Postgres treats as different.
      .groupBy(sql`1`),
    db
      .select({
        level: qualificationLevel.level,
        name: qualificationLevel.name,
        count: sql<number>`count(${institution.id})::int`,
      })
      .from(qualificationLevel)
      .leftJoin(program, and(eq(program.level, qualificationLevel.level), isNull(program.deletedAt)))
      .leftJoin(institution, and(eq(institution.id, program.institutionId), isNull(institution.deletedAt)))
      .groupBy(qualificationLevel.level)
      .orderBy(qualificationLevel.level),
    db
      .select({ evidenceIssues: sql<number>`(count(*) filter (where ${hasEvidenceIssue}))::int` })
      .from(program)
      .innerJoin(institution, eq(institution.id, program.institutionId))
      .where(liveProgram),
    tableLimit === null ? institutionTable : institutionTable.limit(tableLimit),
  ])

  const byStatus = Object.fromEntries(REVIEW_STATUSES.map((s) => [s, 0])) as Record<ReviewStatus, number>
  for (const row of statusRows) byStatus[row.status] = row.count
  const programs = Object.values(byStatus).reduce((sum, n) => sum + n, 0)
  return {
    today,
    institutions: institutionTotals?.total ?? 0,
    institutionsOverdue: institutionTotals?.overdue ?? 0,
    programs,
    bachelorsHonours: levelRows.find((row) => row.level === 8)?.count ?? 0,
    programsOverdue: byStatus.overdue,
    evidenceIssues: programTotals?.evidenceIssues ?? 0,
    byStatus,
    byLevel: levelRows,
    table,
  }
}

/** The dashboard: figures plus the institutions with the most overdue program reviews. */
export const getOverview = createServerFn({ method: 'GET' }).handler(async () => {
  await requirePage('overview', 'view')
  return loadOverview(10)
})

/** "Download report": the same figures and every institution, as an .xlsx (base64). */
export const downloadOverviewReport = createServerFn({ method: 'POST' }).handler(async (): Promise<string> => {
  await requirePage('overview', 'view')
  const o = await loadOverview(null)
  const workbook = new ExcelJS.Workbook()

  const figures = workbook.addWorksheet('Figures')
  figures.columns = [{ width: 46 }, { width: 14 }, { width: 10 }]
  const heading = (text: string) => {
    figures.addRow([])
    figures.addRow([text]).font = { bold: true }
  }
  figures.addRow([`Accreditation overview as of ${formatDate(o.today)}`]).font = { bold: true, size: 14 }
  heading('Totals')
  figures.addRows([
    ['Accredited institutions', o.institutions],
    ['Institutional reviews overdue', o.institutionsOverdue],
    ['Accredited programs', o.programs],
    ["Programs at Bachelor's (Honours) level", o.bachelorsHonours],
    ['Program reviews overdue', o.programsOverdue],
    ['Evidence issues (Evidence 1 or 2 answered No or not provided)', o.evidenceIssues],
  ])
  heading('Program review status')
  figures.addRow(['Status', 'Programs', 'Share']).font = { bold: true }
  for (const s of REVIEW_STATUSES) {
    const share = o.programs ? o.byStatus[s] / o.programs : 0
    figures.addRow([reviewStatusLabels[s], o.byStatus[s], share]).getCell(3).numFmt = '0%'
  }
  heading('Programs by level (RQF)')
  for (const l of o.byLevel) figures.addRow([`Level ${l.level} · ${l.name}`, l.count])

  const table = workbook.addWorksheet('Institutions')
  table.columns = [
    { header: 'Institution', width: 44 },
    { header: 'Acronym', width: 12 },
    { header: 'Ownership', width: 12 },
    { header: 'Programs', width: 10 },
    { header: 'Program reviews overdue', width: 24 },
    { header: 'Evidence issues', width: 16 },
    { header: 'Next institutional review', width: 24 },
    { header: 'Institutional review status', width: 26 },
  ]
  table.getRow(1).font = { bold: true }
  for (const i of o.table)
    table.addRow([
      i.name,
      i.acronym ?? '',
      i.ownership === 'public' ? 'Public' : 'Private',
      i.programCount,
      i.overdueCount,
      i.evidenceIssues,
      i.nextReviewDate ? formatDate(i.nextReviewDate) : '',
      reviewStatusLabels[i.reviewStatus],
    ])
  return Buffer.from(await workbook.xlsx.writeBuffer()).toString('base64')
})
