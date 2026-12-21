import { describe, expect, it } from 'vitest'
import { TEMPLATES } from './columns'
import { buildTemplate, declaredUnzippedSize, IMPORT_MAX_ROWS, readSheet, SheetTooLargeError } from './workbook'

const csv = (text: string) => new TextEncoder().encode(text)

describe('readSheet', () => {
  it('reads the template it builds, ignoring trailing empty columns', async () => {
    const template = await buildTemplate(TEMPLATES.programs)
    expect(declaredUnzippedSize(template)).toBeGreaterThan(template.length)
    const sheet = await readSheet(template, 'xlsx')
    expect(sheet.headers).toEqual([...TEMPLATES.programs])
    expect(sheet.rows).toEqual([])
  })

  it('keeps CSV cells as text, with quoted commas, and skips a title row', async () => {
    const sheet = await readSheet(csv('HEC list\nName,Level,Date\n"Diploma, Solar",8.0,3/15/2015\n,,\nBSc,9,\n'), 'csv')
    expect(sheet.headers).toEqual(['Name', 'Level', 'Date'])
    expect(sheet.firstDataRow).toBe(3)
    expect(sheet.rows[0]).toEqual(['Diploma, Solar', '8.0', '3/15/2015'])
    expect(sheet.rows).toHaveLength(3)
  })

  it('refuses sheets with too many rows or an unreadable zip', async () => {
    const big = csv(`A,B\n${'x,y\n'.repeat(IMPORT_MAX_ROWS + 1)}`)
    await expect(readSheet(big, 'csv')).rejects.toBeInstanceOf(SheetTooLargeError)
    await expect(readSheet(csv('not a zip'), 'xlsx')).rejects.toBeInstanceOf(SheetTooLargeError)
  })
})
