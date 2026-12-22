import { deflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { TEMPLATES } from './columns'
import { buildTemplate, IMPORT_MAX_ROWS, readSheet, SheetTooLargeError, unzippedSizeWithin } from './workbook'

const csv = (text: string) => new TextEncoder().encode(text)

describe('readSheet', () => {
  it('reads the template it builds, ignoring trailing empty columns', async () => {
    const template = await buildTemplate(TEMPLATES.programs)
    expect(unzippedSizeWithin(template, 10_000_000)).toBeGreaterThan(template.length)
    expect(unzippedSizeWithin(template, 1000)).toBeNull()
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
    const carriageReturns = csv(`A,B\r${'x,y\r'.repeat(IMPORT_MAX_ROWS + 1)}`)
    await expect(readSheet(carriageReturns, 'csv')).rejects.toBeInstanceOf(SheetTooLargeError)
    await expect(readSheet(csv('not a zip'), 'xlsx')).rejects.toBeInstanceOf(SheetTooLargeError)
  })
})

describe('unzippedSizeWithin', () => {
  it('counts what entries really inflate to, whatever the file declares', () => {
    const zip = zip1(deflateRawSync(new Uint8Array(5_000_000)), 100) // a few KB that inflate to 5 MB, declaring 100 bytes
    expect(unzippedSizeWithin(zip, 1_000_000)).toBeNull()
    expect(unzippedSizeWithin(zip, 10_000_000)).toBe(5_000_000)
  })

  it('refuses bytes the directory does not account for', () => {
    const zip = zip1(deflateRawSync(new Uint8Array(100)), 100)
    expect(unzippedSizeWithin(zip, 1000)).toBe(100)
    expect(unzippedSizeWithin(concat([new Uint8Array(4), zip]), 1000)).toBeNull() // data before the first entry
    expect(unzippedSizeWithin(concat([zip, new Uint8Array(2)]), 1000)).toBeNull() // bytes after the end record
  })

  it('accepts an exact comment, but not one hiding another end record', () => {
    const zip = zip1(deflateRawSync(new Uint8Array(100)), 100)
    const commented = concat([zip, new Uint8Array(2)])
    new DataView(commented.buffer).setUint16(zip.length - 2, 2, true)
    expect(unzippedSizeWithin(commented, 1000)).toBe(100)

    // An unzipper reading from the end would use the hidden record, so the file is refused.
    const hidden = concat([zip, new Uint8Array(22)])
    const view = new DataView(hidden.buffer)
    view.setUint16(zip.length - 2, 22, true)
    view.setUint32(zip.length, 0x06054b50, true)
    expect(unzippedSizeWithin(hidden, 1000)).toBeNull()
  })
})

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const part of parts) {
    out.set(part, at)
    at += part.length
  }
  return out
}

/** A minimal ZIP with one deflated entry whose headers declare `declaredSize` uncompressed bytes. */
function zip1(data: Uint8Array, declaredSize: number): Uint8Array {
  const name = new TextEncoder().encode('a.xml')
  const local = new DataView(new ArrayBuffer(30))
  local.setUint32(0, 0x04034b50, true)
  local.setUint16(8, 8, true)
  local.setUint32(18, data.length, true)
  local.setUint32(22, declaredSize, true)
  local.setUint16(26, name.length, true)
  const central = new DataView(new ArrayBuffer(46))
  central.setUint32(0, 0x02014b50, true)
  central.setUint16(10, 8, true)
  central.setUint32(20, data.length, true)
  central.setUint32(24, declaredSize, true)
  central.setUint16(28, name.length, true)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, 1, true)
  end.setUint16(10, 1, true)
  end.setUint32(12, 46 + name.length, true)
  end.setUint32(16, 30 + name.length + data.length, true)
  return concat([
    new Uint8Array(local.buffer),
    name,
    data,
    new Uint8Array(central.buffer),
    name,
    new Uint8Array(end.buffer),
  ])
}
