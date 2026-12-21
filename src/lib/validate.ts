import { setResponseStatus } from '@tanstack/react-start/server'
import type { z } from 'zod'

/**
 * For a server function's .validator(): parses the input with the shared Zod schema and
 * answers 400 with the issues when it does not fit (PRD §8, backend validation).
 */
export function validated<T extends z.ZodType>(schema: T) {
  return (data: unknown): z.output<T> => {
    const result = schema.safeParse(data)
    if (result.success) return result.data
    setResponseStatus(400)
    const issue = result.error.issues[0]
    const field = issue?.path.join('.')
    throw new Error(`The data sent was not valid${field ? ` (${field})` : ''}: ${issue?.message ?? 'unknown problem'}`)
  }
}
