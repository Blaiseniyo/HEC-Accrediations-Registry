import { Readable } from 'node:stream'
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
 * Sum of the uncompressed sizes an .xlsx (a ZIP) declares in its central directory, read before unzipping.
 * Returns null when the directory cannot be read or uses ZIP64 (never needed by a real 10 MB workbook).
 */
export function declaredUnzippedSize(bytes: Uint8Array): number | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  // The end-of-central-directory record is in the last 22 bytes plus an optional comment of up to 64 KB.
  for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 22 - 0xffff); at--) {
    if (view.getUint32(at, true) !== 0x06054b50) continue
    const entries = view.getUint16(at + 10, true)
    let entry = view.getUint32(at + 16, true)
    let total = 0
    for (let i = 0; i < entries; i++) {
      if (entry + 46 > bytes.length || view.getUint32(entry, true) !== 0x02014b50) return null
      const size = view.getUint32(entry + 24, true)
      if (size === 0xffffffff) return null
      total += size
      entry +=
        46 + view.getUint16(entry + 28, true) + view.getUint16(entry + 30, true) + view.getUint16(entry + 32, true)
    }
    return total
  }
  return null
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
    let lines = 0
    for (const byte of bytes) if (byte === 0x0a) lines++
    if (lines > IMPORT_MAX_ROWS + 1)
      throw new SheetTooLargeError(`The sheet has more than ${IMPORT_MAX_ROWS} rows. Split it into smaller files.`)
    // Keep CSV cells as text: the checker reads month/day/year dates itself.
    await workbook.csv.read(Readable.from(Buffer.from(bytes)), { map: (value: unknown) => value })
  } else {
    const unzipped = declaredUnzippedSize(bytes)
    if (unzipped === null || unzipped > MAX_UNZIPPED_BYTES)
      throw new SheetTooLargeError('This workbook is too large to import. Split it into smaller files.')
    await workbook.xlsx.load(Buffer.from(bytes) as unknown as ArrayBuffer)
  }
  const sheet = workbook.worksheets[0]
  if (!sheet) return { sheetCount: 0, headers: [], rows: [], firstDataRow: 2 }

  if (sheet.actualRowCount > IMPORT_MAX_ROWS + 1 || sheet.rowCount > IMPORT_MAX_ROWS * 5)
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
