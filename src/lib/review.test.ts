import { describe, expect, it } from 'vitest'
import { todayIso } from './dates'
import { addYearsIso, dueStatus, institutionNextReview, programNextReview, programStatus } from './review'

const TODAY = '2026-12-21'
const program = (overrides: Partial<Parameters<typeof programStatus>[0]> = {}) => ({
  firstAccreditationDate: '2020-10-26',
  lastRevisionApprovalDate: null,
  durationYears: 6,
  approvalStatus: 'approved' as const,
  ...overrides,
})

describe('programNextReview', () => {
  it('never revised: first accreditation + (duration + 2) years (Medical Degree example)', () => {
    expect(programNextReview(program())).toBe('2028-10-26')
  })

  it('revised: last revision approval + (duration + 2) years (BBA Finance example)', () => {
    expect(programNextReview(program({ lastRevisionApprovalDate: '2026-01-26', durationYears: 4 }))).toBe('2032-01-26')
  })

  it('29 Feb basis rolls to 28 Feb in a non-leap year', () => {
    expect(programNextReview(program({ firstAccreditationDate: '2024-02-29', durationYears: 3 }))).toBe('2029-02-28')
    expect(addYearsIso('2024-02-29', 4)).toBe('2028-02-29')
  })

  it('no dates: no next review', () => {
    expect(programNextReview(program({ firstAccreditationDate: null }))).toBeNull()
  })
})

describe('programStatus', () => {
  it('no dates → No date provided', () => {
    expect(programStatus(program({ firstAccreditationDate: null }), TODAY)).toBe('no_date')
  })

  it('not approved wins over every date rule', () => {
    expect(programStatus(program({ approvalStatus: 'not_approved', firstAccreditationDate: null }), TODAY)).toBe(
      'not_approved',
    )
    expect(
      programStatus(program({ approvalStatus: 'not_approved', firstAccreditationDate: '2000-01-01' }), TODAY),
    ).toBe('not_approved')
  })

  it('overdue when the next review is before today', () => {
    // Marketing, AUCA: 13 Dec 2012 + 6 years = 13 Dec 2018
    expect(programStatus(program({ firstAccreditationDate: '2012-12-13', durationYears: 4 }), TODAY)).toBe('overdue')
  })

  it('due within 12 months, including today and up to the day before next year', () => {
    // Big Data, AUCA: 4 Mar 2023 + 4 years = 4 Mar 2027
    expect(programStatus(program({ firstAccreditationDate: '2023-03-04', durationYears: 2 }), TODAY)).toBe('due_soon')
    expect(dueStatus(TODAY, TODAY)).toBe('due_soon')
    expect(dueStatus('2027-12-20', TODAY)).toBe('due_soon')
    expect(dueStatus('2027-12-21', TODAY)).toBe('not_yet_due')
    expect(dueStatus('2026-12-20', TODAY)).toBe('overdue')
  })

  it('not yet due otherwise', () => {
    expect(programStatus(program(), TODAY)).toBe('not_yet_due')
  })
})

describe('institutionNextReview', () => {
  it('without a last review: accreditation + 7 years (AUCA example, overdue)', () => {
    const next = institutionNextReview({ accreditationDate: '1980-11-19', lastReviewDate: null })
    expect(next).toBe('1987-11-19')
    expect(dueStatus(next, TODAY)).toBe('overdue')
  })

  it('with a last review: last review + 7 years', () => {
    const next = institutionNextReview({ accreditationDate: '2004-06-14', lastReviewDate: '2021-05-10' })
    expect(next).toBe('2028-05-10')
    expect(dueStatus(next, TODAY)).toBe('not_yet_due')
  })
})

describe('todayIso', () => {
  it('uses the date in Kigali (UTC+2)', () => {
    expect(todayIso(new Date('2026-12-21T22:30:00Z'))).toBe('2026-12-22')
    expect(todayIso(new Date('2026-12-21T21:59:00Z'))).toBe('2026-12-21')
  })
})
