import { describe, expect, it } from 'vitest'
import { cn } from './utils'

describe('cn', () => {
  it('keeps a custom text size next to a text colour, and merges sizes', () => {
    expect(cn('text-stat', 'text-destructive')).toBe('text-stat text-destructive')
    expect(cn('text-small', 'text-sm')).toBe('text-sm')
  })
})
