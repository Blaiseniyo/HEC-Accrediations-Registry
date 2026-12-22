import { z } from 'zod'
import { todayIso } from '@/lib/dates'
import { EVIDENCE_VERDICTS } from '@/lib/evidence'

// Building blocks shared by the record forms and their server functions (PRD §8, validation in three layers).

/** Trimmed text with repeated spaces collapsed. */
export const cleanText = (field: string, min: number, max: number) =>
  z
    .string()
    .transform((value) => value.trim().replace(/\s+/g, ' '))
    .pipe(
      z
        .string()
        .min(1, `Enter the ${field}`)
        .min(min, `Use at least ${min} characters`)
        .max(max, `Use at most ${max} characters`),
    )

/** Optional text: empty becomes null. */
export const optionalText = (max: number) =>
  z
    .string()
    .transform((value) => value.trim().replace(/\s+/g, ' '))
    .pipe(z.string().max(max, `Use at most ${max} characters`))
    .transform((value) => value || null)

const isoDate = z.iso.date('Enter a valid date')

/** A required date, not in the future. */
export const pastDate = (field: string) =>
  z
    .string()
    .min(1, `Enter the ${field}`)
    .pipe(isoDate)
    .refine((date) => date <= todayIso(), 'The date cannot be in the future')

/** An optional date, not in the future: empty becomes null. */
export const optionalPastDate = z
  .union([z.literal(''), isoDate.refine((date) => date <= todayIso(), 'The date cannot be in the future')])
  .transform((value) => value || null)

export const verdictSchema = z.enum(EVIDENCE_VERDICTS).nullable()
