import { describe, expect, it, vi } from 'vitest'

vi.mock('@/db/schema', () => ({ auditLog: {} })) // only the pure diff is tested here
const { diff } = await import('./audit')

describe('diff', () => {
  it('lists only changed fields, with null for missing values', () => {
    expect(diff({ name: 'A', role: 'viewer' }, { name: 'A', role: 'editor' })).toEqual({
      role: { from: 'viewer', to: 'editor' },
    })
    expect(diff({}, { name: 'A' })).toEqual({ name: { from: null, to: 'A' } })
  })

  it('compares nested access by value', () => {
    const access = { users: { view: true, edit: false } }
    expect(diff({ access }, { access: structuredClone(access) })).toEqual({})
  })
})
