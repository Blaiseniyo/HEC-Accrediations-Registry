import { z } from 'zod'
import { firstCommentSchema } from './comments'
import { cleanText, optionalPastDate, optionalText, pastDate, verdictSchema } from './common'

/** Whole numbers typed into a text or number field. */
const wholeNumber = (field: string, min: number, max: number) =>
  z
    .string()
    .min(1, `Enter the ${field}`)
    .pipe(z.coerce.number<string>(`Enter the ${field} as a number`).int('Use a whole number'))
    .pipe(z.number().min(min, `Use ${min} to ${max}`).max(max, `Use ${min} to ${max}`))

export const programSchema = z
  .object({
    institutionId: z.uuid('Choose the institution'),
    name: cleanText('program name', 3, 300),
    level: z
      .string()
      .min(1, 'Choose the level')
      .pipe(
        z.coerce.number<string>().int().min(6, 'Choose a level from 6 to 10').max(10, 'Choose a level from 6 to 10'),
      ),
    durationYears: wholeNumber('program duration', 1, 10),
    firstAccreditationDate: pastDate('first accreditation date'),
    lastRevisionApprovalDate: optionalPastDate,
    approvalStatus: z.enum(['approved', 'not_approved']),
    revisionSubmitted: z.enum(['', 'yes', 'no']).transform((v) => (v === '' ? null : v === 'yes')),
    evidence1Correct: verdictSchema,
    evidence2Correct: verdictSchema,
    evidenceIssueDetail: optionalText(1000),
  })
  .refine((p) => !p.lastRevisionApprovalDate || p.lastRevisionApprovalDate >= p.firstAccreditationDate, {
    path: ['lastRevisionApprovalDate'],
    message: 'The revision approval cannot be before the first accreditation',
  })

export type ProgramFormValues = z.input<typeof programSchema>
export type ProgramInput = z.output<typeof programSchema>

export const updateProgramSchema = programSchema.and(z.object({ id: z.uuid() }))

/** Add program also takes the "Any comment?" text. */
export const newProgramSchema = programSchema.and(z.object({ comment: firstCommentSchema }))
export type NewProgramFormValues = z.input<typeof newProgramSchema>
