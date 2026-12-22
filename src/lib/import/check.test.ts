import { describe, expect, it } from 'vitest'
import { type Cell, checkRows, type ImportSettings, parseDate, parseLevel, parseVerdict } from './check'
import { matchColumns, TEMPLATES } from './columns'

const headers = [...TEMPLATES.programs, 'Revision basis date', 'Next revision due', 'Revision status']
const settings: ImportSettings = {
  mode: 'institutions_and_programs',
  columns: matchColumns(headers),
  durations: { 8: 4, 9: 2 },
  defaultOwnership: 'private',
}
// S/N, institution, accreditation date, program, level, first accreditation, last revision, comment, ev1, ev2, revision submitted, issue detail
const row = (...cells: Cell[]): Cell[] => cells

describe('matchColumns', () => {
  it('matches every HEC header, ignoring case and spacing, and marks calculated columns', () => {
    const uses = matchColumns(['s/n', ' name of the  institution ', 'LEVELS', 'Next revision due', 'Notes'])
    expect(uses).toEqual(['ignore', 'institutionName', 'level', 'calculated', 'ignore'])
    expect(matchColumns(headers).filter((use) => use === 'ignore')).toEqual(['ignore']) // only S/N
  })
})

describe('cell parsing', () => {
  it('reads dates as Excel serials, real dates and month/day/year text', () => {
    expect(parseDate(29544)).toEqual({ ok: true, value: '1980-11-19' })
    expect(parseDate(new Date(Date.UTC(2020, 9, 26)))).toEqual({ ok: true, value: '2020-10-26' })
    expect(parseDate('11/19/1980')).toEqual({ ok: true, value: '1980-11-19' })
    expect(parseDate('')).toEqual({ ok: true, value: null })
    expect(parseDate('2/30/2020').ok).toBe(false)
    expect(parseDate('19-11-1980').ok).toBe(false)
    expect(parseDate('1/1/2999').ok).toBe(false)
  })

  it('accepts levels 6 to 10 stored as 8.0, and the three verdicts', () => {
    expect(parseLevel(8.0)).toEqual({ ok: true, value: 8 })
    expect(parseLevel('9')).toEqual({ ok: true, value: 9 })
    expect(parseLevel('X').ok).toBe(false)
    expect(parseLevel(8.5).ok).toBe(false)
    expect(parseVerdict(' not provided by institution ')).toEqual({ ok: true, value: 'not_provided' })
    expect(parseVerdict('Maybe').ok).toBe(false)
  })
})

describe('checkRows', () => {
  const rows = [
    row(
      1,
      'Adventist University of Central Africa',
      '11/19/1980',
      'BBA Finance',
      8.0,
      '12/13/2012',
      '1/26/2026',
      null,
      'Yes',
      'Yes',
      'Yes',
      null,
    ),
    row(
      2,
      null,
      null,
      'BBA Accounting',
      8,
      41256,
      null,
      'NOT APPROVED: Programs not approved',
      'Yes',
      'No',
      null,
      'Letter missing',
    ),
    row(null, null, null, null, null, null, null, null, null, null, null, null),
    row(3, null, null, 'MSc Data', 9, null, null, null, 'Not provided by institution', null, 'No', null),
  ]

  it('carries the institution down, applies level durations and reads NOT APPROVED comments', () => {
    const check = checkRows(rows, settings, new Set())
    expect(check.counts).toMatchObject({ institutions: 1, programs: 3, evidenceNo: 1, noDates: 1, errors: 0 })
    expect(check.institutions[0]?.values).toMatchObject({ accreditationDate: '1980-11-19', ownership: 'private' })
    const [finance, accounting, data] = check.programs
    expect(finance?.values).toMatchObject({
      durationYears: 4,
      lastRevisionApprovalDate: '2026-01-26',
      revisionSubmitted: true,
    })
    expect(accounting?.values.approvalStatus).toBe('not_approved')
    expect(accounting?.comment).toBe('NOT APPROVED: Programs not approved')
    expect(accounting?.values.firstAccreditationDate).toBe('2012-12-13')
    expect(data?.values).toMatchObject({ durationYears: 2, evidence1Correct: 'not_provided', revisionSubmitted: false })
    expect(check.issues.map((i) => `${i.row} ${i.severity}`)).toEqual(['3 warning', '5 warning'])
  })

  it('blocks unknown levels, bad dates and verdicts, and duplicate rows', () => {
    const bad = [
      ...rows,
      row(4, null, null, 'BBA Finance', 8, null, null, null, null, null, null, null),
      row(5, null, null, 'Diploma', 'X', null, null, null, null, null, null, null),
      row(6, null, null, 'BSc IT', 8, '31/12/2020', null, null, 'Maybe', null, null, null),
    ]
    const check = checkRows(bad, settings, new Set())
    expect(check.counts.errors).toBe(4)
    expect(check.issues.filter((i) => i.severity === 'error').map((i) => i.row)).toEqual([6, 7, 8, 8])
  })

  it('asks for ownership and accreditation date only for new institutions', () => {
    const noDate = [row(1, 'New College', null, 'BSc Nursing', 8, '1/1/2020', null, null, null, null, null, null)]
    const strict = { ...settings, defaultOwnership: null }
    expect(checkRows(noDate, strict, new Set()).issues.map((i) => i.message)).toEqual([
      'New College is new and has no date of institution accreditation',
      'New College is new: choose its ownership',
    ])
    expect(checkRows(noDate, strict, new Set(['new college'])).counts.errors).toBe(0)
  })

  it('ignores program columns in institutions-only mode', () => {
    const check = checkRows(rows, { ...settings, mode: 'institutions_only' }, new Set())
    expect(check.counts).toMatchObject({ institutions: 1, programs: 0, errors: 0 })
  })
})
