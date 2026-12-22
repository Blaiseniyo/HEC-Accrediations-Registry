import type { z } from 'zod'

// TanStack Form glue for the shared Zod schemas: one field on blur, the whole form on submit.

/** Form-level validator: field errors keyed by field name, or nothing when valid. */
export function formErrors(schema: z.ZodType, value: unknown): { fields: Record<string, string> } | undefined {
  const result = schema.safeParse(value)
  if (result.success) return undefined
  const fields: Record<string, string> = {}
  for (const issue of result.error.issues) {
    const key = issue.path[0]
    if (typeof key === 'string' && !fields[key]) fields[key] = issue.message
  }
  return { fields }
}

/** Field-level validator from the field's own schema. */
export function fieldError(schema: z.ZodType | undefined, value: unknown): string | undefined {
  if (!schema) return undefined
  const result = schema.safeParse(value)
  return result.success ? undefined : result.error.issues[0]?.message
}
