import { describe, expect, it } from 'vitest'
import { formatDate } from './dates'

describe('formatDate', () => {
  it('shows dates as YYYY-MM-DD', () => {
    expect(formatDate('2020-10-26')).toBe('2020-10-26')
    expect(formatDate('1980-11-19')).toBe('1980-11-19')
  })

  it('shows a moment in time as its date in Kigali', () => {
    expect(formatDate(new Date('2026-12-21T22:30:00Z'))).toBe('2026-12-22')
  })

  it('uses the fallback when there is no date', () => {
    expect(formatDate(null, '—')).toBe('—')
  })
})
