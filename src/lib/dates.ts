import { format, parseISO } from 'date-fns'

/** ISO calendar date as stored in Postgres `date` columns, e.g. "2020-10-26". */
export type IsoDate = string

/** Display format used across the app: "26 Oct 2020". */
export function formatDate(value: Date | IsoDate | null | undefined, fallback = ''): string {
  if (!value) return fallback
  const date = typeof value === 'string' ? parseISO(value) : value
  return format(date, 'd MMM yyyy')
}

export function toIsoDate(date: Date): IsoDate {
  return format(date, 'yyyy-MM-dd')
}

const kigaliDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Kigali' }) // en-CA formats as YYYY-MM-DD

/** Today's date in Rwanda, whatever time zone the server or browser runs in. */
export function todayIso(now = new Date()): IsoDate {
  return kigaliDate.format(now)
}
