import { describe, expect, it } from 'vitest'
import {
  accessSummary,
  effectiveAccess,
  firstViewablePage,
  isWithin,
  limitAccess,
  noAccess,
  normaliseAccess,
  roleTemplates,
} from './roles'

describe('roleTemplates', () => {
  it('match PRD §6', () => {
    expect(accessSummary('editor', roleTemplates.editor)).toBe('Institutions, Programs, Import data · can edit')
    expect(accessSummary('viewer', roleTemplates.viewer)).toBe('Overview, Institutions, Programs · view only')
    expect(roleTemplates.editor.users).toEqual({ view: false, edit: false })
    expect(roleTemplates.editor.overview).toEqual({ view: true, edit: false })
  })
})

describe('effectiveAccess', () => {
  it('gives administrators everything whatever is stored', () => {
    expect(effectiveAccess('admin', [])).toEqual(roleTemplates.admin)
  })

  it('uses stored rows for other roles', () => {
    const access = effectiveAccess('editor', [{ page: 'programs', canView: true, canEdit: true }])
    expect(access.programs).toEqual({ view: true, edit: true })
    expect(access.institutions).toEqual({ view: false, edit: false })
  })
})

describe('normaliseAccess', () => {
  it('makes edit imply view and never allows editing the Overview', () => {
    const access = normaliseAccess({
      ...noAccess,
      overview: { view: true, edit: true },
      import: { view: false, edit: true },
    })
    expect(access.overview).toEqual({ view: true, edit: false })
    expect(access.import).toEqual({ view: true, edit: true })
  })
})

describe('accessSummary', () => {
  it('matches the design examples', () => {
    expect(accessSummary('admin', noAccess)).toBe('All pages · can edit')
    const clerk = effectiveAccess('editor', [
      { page: 'import', canView: true, canEdit: true },
      { page: 'programs', canView: true, canEdit: true },
    ])
    expect(accessSummary('editor', clerk)).toBe('Programs, Import data · can edit')
    const leadership = effectiveAccess('viewer', [
      { page: 'overview', canView: true, canEdit: false },
      { page: 'institutions', canView: true, canEdit: false },
    ])
    expect(accessSummary('viewer', leadership)).toBe('Overview, Institutions · view only')
    expect(accessSummary('viewer', noAccess)).toBe('No pages')
  })
})

describe('firstViewablePage', () => {
  it('finds the first page in menu order', () => {
    expect(firstViewablePage(effectiveAccess('editor', [{ page: 'import', canView: true, canEdit: false }]))).toBe(
      'import',
    )
    expect(firstViewablePage(noAccess)).toBeUndefined()
  })
})

describe('isWithin', () => {
  it('allows equal or smaller access and refuses anything extra', () => {
    const officer = roleTemplates.editor
    expect(isWithin(roleTemplates.viewer, officer)).toBe(true)
    expect(isWithin(officer, officer)).toBe(true)
    expect(isWithin(roleTemplates.admin, officer)).toBe(false) // users page
    expect(isWithin(officer, roleTemplates.viewer)).toBe(false) // edit rights
  })
})

describe('limitAccess', () => {
  it('trims a template to what the limit allows', () => {
    const officer = effectiveAccess('editor', [
      { page: 'overview', canView: true, canEdit: false },
      { page: 'institutions', canView: true, canEdit: true },
    ])
    const trimmed = limitAccess(roleTemplates.editor, officer)
    expect(trimmed.import).toEqual({ view: false, edit: false })
    expect(trimmed.institutions).toEqual({ view: true, edit: true })
    expect(isWithin(trimmed, officer)).toBe(true)
  })
})
