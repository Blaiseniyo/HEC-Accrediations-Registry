import { Readable } from 'node:stream'
import ExcelJS from 'exceljs'
import type { Cell } from './check'

// Server only: turns an uploaded .xlsx or .csv into plain header and row values for the checker.

export type Sheet = { sheetCount: number; headers: string[]; rows: Cell[][]; firstDataRow: number }

export const IMPORT_MAX_MB = 10
export const IMPORT_MAX_BYTES = IMPORT_MAX_MB * 1024 * 1024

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
    // Keep CSV cells as text: the checker reads month/day/year dates itself.
    await workbook.csv.read(Readable.from(Buffer.from(bytes)), { map: (value: unknown) => value })
  } else {
    await workbook.xlsx.load(Buffer.from(bytes) as unknown as ArrayBuffer)
  }
  const sheet = workbook.worksheets[0]
  if (!sheet) return { sheetCount: 0, headers: [], rows: [], firstDataRow: 2 }

  const grid: Cell[][] = []
  sheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
    const values = row.values as ExcelJS.CellValue[] // 1-based: index 0 is unused
    grid[rowNumber - 1] = values.slice(1).map(plain)
  })
  const isBlank = (cell: Cell) => cell === null || String(cell).trim() === ''
  // The header row is the first with two or more filled cells (a title row above it is skipped).
  const headerIndex = grid.findIndex((row) => (row ?? []).filter((cell) => !isBlank(cell)).length >= 2)
  if (headerIndex === -1) return { sheetCount: workbook.worksheets.length, headers: [], rows: [], firstDataRow: 2 }
  const headerCells = grid[headerIndex] ?? []
  // Trailing empty columns are ignored (the HEC file has 25 columns, 15 used).
  let width = headerCells.length
  while (width > 0 && isBlank(headerCells[width - 1] ?? null)) width--
  const headers = headerCells.slice(0, width).map((cell) => (cell === null ? '' : String(cell).trim()))
  const rows = grid.slice(headerIndex + 1).map((row) => Array.from({ length: width }, (_, i) => row?.[i] ?? null))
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
