import { Readable } from 'node:stream'
import { inflateRawSync } from 'node:zlib'
import ExcelJS from 'exceljs'
import type { Cell } from './check'

// Server only: turns an uploaded .xlsx or .csv into plain header and row values for the checker.

export type Sheet = { sheetCount: number; headers: string[]; rows: Cell[][]; firstDataRow: number }

export const IMPORT_MAX_MB = 10
export const IMPORT_MAX_BYTES = IMPORT_MAX_MB * 1024 * 1024
// Limits on what a file may expand to, so a small file cannot exhaust the server's memory.
const MAX_UNZIPPED_BYTES = 100 * 1024 * 1024
export const IMPORT_MAX_ROWS = 20_000
export const IMPORT_MAX_COLUMNS = 200

export class SheetTooLargeError extends Error {}

/**
 * Inflates every entry of an .xlsx (a ZIP) with a hard output limit, before ExcelJS unzips it, so a small
 * file that expands enormously is refused. Sizes the file declares are not trusted: the real output is
 * counted. Returns the total, or null when the file is not a plain, fully accounted-for ZIP or passes the limit.
 *
 * The layout must be canonical (entries back to back from byte 0, in any order, then the central directory, then the end
 * record and its comment, nothing else, no ZIP64): then any unzipper, ExcelJS's included, sees exactly the entries checked here.
 */
export function unzippedSizeWithin(bytes: Uint8Array, limit: number): number | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const u16 = (at: number) => view.getUint16(at, true)
  const u32 = (at: number) => view.getUint32(at, true)
  // Like JSZip (ExcelJS's unzipper), take the last end-record signature in the file; it must be followed only
  // by its comment, whose length fills the rest. A fake record hidden in a comment is therefore refused.
  let end = -1
  for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 22 - 0xffff); at--)
    if (u32(at) === 0x06054b50) {
      end = at
      break
    }
  if (end === -1 || end + 22 + u16(end + 20) !== bytes.length) return null
  const count = u16(end + 10)
  const directorySize = u32(end + 12)
  const directoryStart = u32(end + 16)
  const singleDisk = u16(end + 4) === 0 && u16(end + 6) === 0 && u16(end + 8) === count
  const noZip64 = count !== 0xffff && directorySize !== 0xffffffff && directoryStart !== 0xffffffff
  if (!singleDisk || !noZip64 || directoryStart + directorySize !== end) return null

  let entry = directoryStart
  const spans: [number, number][] = [] // where each entry starts and ends in the file
  let total = 0
  try {
    for (let i = 0; i < count; i++) {
      if (entry + 46 > end || u32(entry) !== 0x02014b50) return null
      const flags = u16(entry + 8)
      const method = u16(entry + 10)
      const compressedSize = u32(entry + 20)
      const local = u32(entry + 42)
      if (compressedSize === 0xffffffff || u16(entry + 34) !== 0) return null
      if (local + 30 > directoryStart || u32(local) !== 0x04034b50) return null
      const start = local + 30 + u16(local + 26) + u16(local + 28)
      let next = start + compressedSize
      if (next > directoryStart) return null
      // An optional data descriptor follows the data when bit 3 is set (12 bytes, or 16 with its signature).
      if (flags & 0x8) next += next + 4 <= directoryStart && u32(next) === 0x08074b50 ? 16 : 12
      const data = bytes.subarray(start, start + compressedSize)
      if (method === 0) total += data.length
      else if (method === 8) total += inflateRawSync(data, { maxOutputLength: Math.max(1, limit - total + 1) }).length
      else return null
      if (total > limit) return null
      spans.push([local, next])
      entry += 46 + u16(entry + 28) + u16(entry + 30) + u16(entry + 32)
    }
  } catch {
    return null // corrupt data, or the output limit was passed while inflating
  }
  if (entry !== end) return null // nothing hidden in the directory after its last record
  // The directory may list entries in any order, but together they must cover every byte before it, once.
  spans.sort((a, b) => a[0] - b[0])
  let covered = 0
  for (const [start, stop] of spans) {
    if (start !== covered) return null
    covered = stop
  }
  return covered === directoryStart ? total : null
}

export const importFileType = (fileName: string): 'xlsx' | 'csv' | null => {
  const name = fileName.toLowerCase()
  return name.endsWith('.xlsx') ? 'xlsx' : name.endsWith('.csv') ? 'csv' : null
}

/** ExcelJS cell values can be formulas, rich text or hyperlinks; keep the value a person sees. */
function plain(value: ExcelJS.CellValue): Cell {
  if (value === null || value === undefined) return null
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || value instanceof Date)
    return value
  if ('richText' in value) return value.richText.map((part) => part.text).join('')
  if ('result' in value) return plain(value.result as ExcelJS.CellValue)
  if ('text' in value && typeof value.text === 'string') return value.text
  return null
}

export async function readSheet(bytes: Uint8Array, type: 'xlsx' | 'csv'): Promise<Sheet> {
  const workbook = new ExcelJS.Workbook()
  if (type === 'csv') {
    // Line breaks may be LF, CRLF or a lone CR; each counts once.
    let lines = 0
    bytes.forEach((byte, i) => {
      if (byte === 0x0a || (byte === 0x0d && bytes[i + 1] !== 0x0a)) lines++
    })
    if (lines > IMPORT_MAX_ROWS + 1)
      throw new SheetTooLargeError(`The sheet has more than ${IMPORT_MAX_ROWS} rows. Split it into smaller files.`)
    // Keep CSV cells as text: the checker reads month/day/year dates itself.
    await workbook.csv.read(Readable.from(Buffer.from(bytes)), { map: (value: unknown) => value })
  } else {
    if (unzippedSizeWithin(bytes, MAX_UNZIPPED_BYTES) === null)
      throw new SheetTooLargeError('This workbook is too large to import. Split it into smaller files.')
    await workbook.xlsx.load(Buffer.from(bytes) as unknown as ArrayBuffer)
  }
  const sheet = workbook.worksheets[0]
  if (!sheet) return { sheetCount: 0, headers: [], rows: [], firstDataRow: 2 }

  // rowCount is the last row number, so empty rows in between count too: the grid below has that many rows.
  if (sheet.rowCount > IMPORT_MAX_ROWS + 10)
    throw new SheetTooLargeError(`The sheet has more than ${IMPORT_MAX_ROWS} rows. Split it into smaller files.`)
  const grid: Cell[][] = []
  sheet.eachRow((row, rowNumber) => {
    const values = (row.values as ExcelJS.CellValue[]).slice(1, IMPORT_MAX_COLUMNS + 1) // 1-based: index 0 is unused
    grid[rowNumber - 1] = values.map(plain)
  })
  const isBlank = (cell: Cell) => cell === null || String(cell).trim() === ''
  // The header row is the first with two or more filled cells (a title row above it is skipped).
  const headerIndex = grid.findIndex((row) => (row ?? []).filter((cell) => !isBlank(cell)).length >= 2)
  if (headerIndex === -1) return { sheetCount: workbook.worksheets.length, headers: [], rows: [], firstDataRow: 2 }
  const headerCells = grid[headerIndex] ?? []
  // Trailing empty columns are ignored (the HEC file has 25 columns, 15 used).
  let width = headerCells.length
  while (width > 0 && isBlank(headerCells[width - 1] ?? null)) width--
  if (width > IMPORT_MAX_COLUMNS) throw new SheetTooLargeError(`The sheet has more than ${IMPORT_MAX_COLUMNS} columns.`)
  const headers = headerCells.slice(0, width).map((cell) => (cell === null ? '' : String(cell).trim()))
  // Rows skipped by eachRow (empty) stay as holes in the grid; Array.from fills them as empty rows.
  const rows = Array.from({ length: grid.length - headerIndex - 1 }, (_, r) => {
    const row = grid[headerIndex + 1 + r]
    return Array.from({ length: width }, (_, i) => row?.[i] ?? null)
  })
  return { sheetCount: workbook.worksheets.length, headers, rows, firstDataRow: headerIndex + 2 }
}

/** A one-sheet .xlsx with only the header row, for staff to fill in. */
export async function buildTemplate(headers: readonly string[]): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Records')
  sheet.addRow([...headers])
  sheet.getRow(1).font = { bold: true }
  sheet.columns.forEach((column, i) => {
    column.width = Math.max(14, (headers[i]?.length ?? 10) + 2)
  })
  return new Uint8Array(await workbook.xlsx.writeBuffer())
}
