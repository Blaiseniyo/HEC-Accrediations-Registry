import { sql } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'
import { addYearsIso, dueStatus, institutionNextReview, programNextReview, programStatus } from '@/lib/review'

// PRD §5: the SQL status helper and the TypeScript status must agree. Runs against the seeded
// development database (`pnpm db:seed`).

const hasDatabase = Boolean(process.env.DATABASE_URL)
const TODAY = '2026-12-21'

describe.skipIf(!hasDatabase)('review rules in SQL match src/lib/review.ts', async () => {
  const { db } = await import('@/db')
  const { institution, program } = await import('@/db/schema')
  const { dueStatusSql, programStatusSql } = await import('@/lib/review')
  afterAll(() => db.$client.end())

  it('program status and next review, for every seeded program', async () => {
    const rows = await db
      .select({
        firstAccreditationDate: program.firstAccreditationDate,
        lastRevisionApprovalDate: program.lastRevisionApprovalDate,
        durationYears: program.durationYears,
        approvalStatus: program.approvalStatus,
        nextReviewDate: program.nextReviewDate,
        sqlStatus: programStatusSql(program, TODAY),
      })
      .from(program)
    expect(rows.length).toBeGreaterThan(0)
    for (const row of rows) {
      expect(row.nextReviewDate).toBe(programNextReview(row))
      expect(row.sqlStatus).toBe(programStatus(row, TODAY))
    }
    expect(new Set(rows.map((r) => r.sqlStatus)).size).toBe(5) // the seed covers every status
  })

  it('institution next review and status, for every seeded institution', async () => {
    const rows = await db
      .select({
        accreditationDate: institution.accreditationDate,
        lastReviewDate: institution.lastReviewDate,
        nextReviewDate: institution.nextReviewDate,
        sqlStatus: dueStatusSql(institution.nextReviewDate, TODAY),
      })
      .from(institution)
    for (const row of rows) {
      expect(row.nextReviewDate).toBe(institutionNextReview(row))
      expect(row.sqlStatus).toBe(dueStatus(row.nextReviewDate, TODAY))
    }
  })

  it('edge cases: boundaries of the 12-month window and 29 February', async () => {
    const cases = ['2026-12-20', TODAY, '2027-12-20', '2027-12-21', '2028-02-29']
    for (const date of cases) {
      const {
        rows: [row],
      } = await db.execute<{ status: string }>(sql`select ${dueStatusSql(sql`${date}::date`, TODAY)} as status`)
      expect(row?.status, date).toBe(dueStatus(date, TODAY))
    }
    const {
      rows: [leap],
    } = await db.execute<{ next: string }>(
      sql`select ('2024-02-29'::date + make_interval(years => 5))::date::text as next`,
    )
    expect(leap?.next).toBe(addYearsIso('2024-02-29', 5))
  })
})
