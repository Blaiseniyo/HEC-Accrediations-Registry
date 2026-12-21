import { describe, expect, it } from 'vitest'
import { safeRedirect, signInSchema } from './auth'

describe('safeRedirect', () => {
  it.each([
    ['/institutions', '/institutions'],
    ['/programs/1?tab=x', '/programs/1?tab=x'],
  ])('keeps same-site path %s', (input, expected) => {
    expect(safeRedirect(input)).toBe(expected)
  })

  it.each([
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    '/\t/evil.example',
    '/\n/evil.example',
    '/.//evil.example',
    '/x/..//evil.example',

    'javascript:alert(1)',
    '',
    undefined,
    42,
  ])('falls back to / for %s', (input) => {
    expect(safeRedirect(input)).toBe('/')
  })
})

describe('signInSchema', () => {
  it('normalises the email', () => {
    const parsed = signInSchema.parse({ email: '  Officer@HEC.gov.rw ', password: 'x', rememberMe: false })
    expect(parsed.email).toBe('officer@hec.gov.rw')
  })

  it('requires a valid email and a password', () => {
    const result = signInSchema.safeParse({ email: 'not-an-email', password: '', rememberMe: false })
    expect(result.success).toBe(false)
    expect(result.error?.issues.map((i) => i.path[0])).toEqual(['email', 'password'])
  })
})
