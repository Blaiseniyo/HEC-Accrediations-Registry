import { z } from 'zod'
import { cleanText, optionalPastDate, optionalText, pastDate, verdictSchema } from './common'

export const institutionSchema = z
  .object({
    name: cleanText('name of the institution', 3, 200),
    acronym: z
      .string()
      .transform((value) => value.trim().toUpperCase())
      .pipe(
        z
          .string()
          .max(20, 'Use at most 20 characters')
          .regex(/^[A-Z0-9&-]*$/, 'Use letters, digits, - and & only'),
      )
      .transform((value) => value || null),
    ownership: z.enum(['public', 'private'], 'Choose the ownership'),
    mainCampus: optionalText(120),
    accreditationDate: pastDate('date of institution accreditation'),
    lastReviewDate: optionalPastDate,
    accreditationEvidence: verdictSchema,
    lastReviewEvidence: verdictSchema,
  })
  .refine((i) => !i.lastReviewDate || i.lastReviewDate >= i.accreditationDate, {
    path: ['lastReviewDate'],
    message: 'The last review cannot be before the accreditation date',
  })

/** What the form holds: every text field is a string, empty when not filled in. */
export type InstitutionFormValues = z.input<typeof institutionSchema>
export type InstitutionInput = z.output<typeof institutionSchema>

export const updateInstitutionSchema = institutionSchema.and(z.object({ id: z.uuid() }))
