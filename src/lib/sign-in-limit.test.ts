import { describe, expect, it, vi } from 'vitest'

vi.mock('@/db', () => ({ db: {} })) // only the pure helper is tested here
const { attemptKey } = await import('./sign-in-limit')

describe('attemptKey', () => {
  it('ignores email case and surrounding spaces', () => {
    expect(attemptKey(' Officer@HEC.gov.rw', '10.0.0.1')).toBe(attemptKey('officer@hec.gov.rw', '10.0.0.1'))
  })

  it('separates the same email from different IPs', () => {
    expect(attemptKey('a@hec.gov.rw', '10.0.0.1')).not.toBe(attemptKey('a@hec.gov.rw', '10.0.0.2'))
  })
})
