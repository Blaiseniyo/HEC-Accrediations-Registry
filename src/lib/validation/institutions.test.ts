import { describe, expect, it } from 'vitest'
import { todayIso } from '@/lib/dates'
import { institutionSchema } from './institutions'

const valid = {
  name: '  Kigali   Institute of  Testing ',
  acronym: ' kit ',
  ownership: 'public',
  mainCampus: '',
  accreditationDate: '2010-05-04',
  lastReviewDate: '',
  accreditationEvidence: null,
  lastReviewEvidence: 'yes',
}

const errorFor = (patch: Record<string, unknown>) => {
  const result = institutionSchema.safeParse({ ...valid, ...patch })
  return result.success ? undefined : result.error.issues[0]
}

describe('institutionSchema', () => {
  it('cleans text: trims, collapses spaces, uppercases the acronym, empty optional fields become null', () => {
    expect(institutionSchema.parse(valid)).toEqual({
      ...valid,
      name: 'Kigali Institute of Testing',
      acronym: 'KIT',
      mainCampus: null,
      lastReviewDate: null,
    })
  })

  it('rejects short names, bad acronyms and a missing ownership', () => {
    expect(errorFor({ name: 'ab' })?.path).toEqual(['name'])
    expect(errorFor({ acronym: 'A.U' })?.message).toBe('Use letters, digits, - and & only')
    expect(errorFor({ ownership: '' })?.message).toBe('Choose the ownership')
    expect(errorFor({ mainCampus: 'x'.repeat(121) })?.path).toEqual(['mainCampus'])
  })

  it('rejects future dates and a last review before the accreditation', () => {
    const tomorrow = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10)
    expect(errorFor({ accreditationDate: '' })?.message).toBe('Enter the date of institution accreditation')
    expect(errorFor({ accreditationDate: tomorrow })?.message).toBe('The date cannot be in the future')
    expect(errorFor({ lastReviewDate: '2009-01-01' })?.message).toBe(
      'The last review cannot be before the accreditation date',
    )
    expect(errorFor({ accreditationDate: '2021-02-30' })?.message).toBe('Enter a valid date')
    expect(errorFor({ lastReviewDate: todayIso() })).toBeUndefined()
  })
})
