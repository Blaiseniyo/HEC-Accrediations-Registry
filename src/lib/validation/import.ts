import { z } from 'zod'
import { IMPORT_FIELDS } from '@/lib/import/columns'

const fileName = z.string().trim().min(1).max(255)

export const importStartSchema = z.object({
  fileName: fileName.refine((name) => /\.(xlsx|csv)$/i.test(name), 'Choose an .xlsx or .csv file.'),
  sizeBytes: z
    .number()
    .int()
    .positive('This file is empty.')
    .max(10 * 1024 * 1024, 'This file is larger than 10 MB.'),
})

export const importFileSchema = z.object({ batchId: z.uuid(), fileName })

export const importSettingsSchema = z.object({
  mode: z.enum(['institutions_only', 'institutions_and_programs']),
  columns: z.array(z.enum([...IMPORT_FIELDS, 'calculated', 'ignore'])).max(200),
  durations: z.record(z.string().regex(/^(6|7|8|9|10)$/), z.number().int().min(1).max(10)),
  defaultOwnership: z.enum(['public', 'private']).nullable(),
})

export const importRunSchema = importFileSchema.and(z.object({ settings: importSettingsSchema }))
export type ImportSettingsInput = z.infer<typeof importSettingsSchema>
