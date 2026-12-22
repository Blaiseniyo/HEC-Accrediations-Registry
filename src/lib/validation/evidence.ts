import { z } from 'zod'
import { EVIDENCE_KINDS, MAX_EVIDENCE_BYTES } from '@/lib/evidence'

const fileName = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .refine((name) => name.toLowerCase().endsWith('.pdf'), 'Choose a PDF file.')

export const evidenceUploadSchema = z.object({
  ownerId: z.uuid(),
  kind: z.enum(EVIDENCE_KINDS),
  fileName,
  sizeBytes: z
    .number()
    .int()
    .positive('This file is empty.')
    .max(MAX_EVIDENCE_BYTES, 'This file is larger than 20 MB.'),
})

export const evidenceConfirmSchema = z.object({
  ownerId: z.uuid(),
  kind: z.enum(EVIDENCE_KINDS),
  fileId: z.uuid(),
  fileName,
})
