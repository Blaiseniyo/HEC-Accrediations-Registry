import { describe, expect, it } from 'vitest'
import { programSchema } from './programs'

const valid = {
  institutionId: '85302492-ab5a-4fb3-b7c0-6e1510c5ae91',
  name: ' Bachelor of  Science in Testing ',
  level: '8',
  durationYears: '4',
  firstAccreditationDate: '2015-03-26',
  lastRevisionApprovalDate: '',
  approvalStatus: 'approved',
  revisionSubmitted: '',
  evidence1Correct: 'yes',
  evidence2Correct: null,
  evidenceIssueDetail: '  ',
}

const issue = (patch: Record<string, unknown>) => {
  const result = programSchema.safeParse({ ...valid, ...patch })
  return result.success ? undefined : result.error.issues[0]
}

describe('programSchema', () => {
  it('turns the form strings into typed values', () => {
    expect(programSchema.parse(valid)).toEqual({
      ...valid,
      name: 'Bachelor of Science in Testing',
      level: 8,
      durationYears: 4,
      lastRevisionApprovalDate: null,
      revisionSubmitted: null,
      evidenceIssueDetail: null,
    })
    expect(programSchema.parse({ ...valid, revisionSubmitted: 'no' }).revisionSubmitted).toBe(false)
  })

  it('checks level, duration, institution and date order', () => {
    expect(issue({ level: '5' })?.message).toBe('Choose a level from 6 to 10')
    expect(issue({ level: '' })?.message).toBe('Choose the level')
    expect(issue({ durationYears: '11' })?.message).toBe('Use 1 to 10')
    expect(issue({ durationYears: '2.5' })?.message).toBe('Use a whole number')
    expect(issue({ institutionId: '' })?.message).toBe('Choose the institution')
    expect(issue({ lastRevisionApprovalDate: '2014-01-01' })?.path).toEqual(['lastRevisionApprovalDate'])
    expect(issue({ evidenceIssueDetail: 'x'.repeat(1001) })?.path).toEqual(['evidenceIssueDetail'])
  })
})
