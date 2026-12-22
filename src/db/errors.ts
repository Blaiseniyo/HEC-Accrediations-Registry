/** The constraint a unique violation (Postgres 23505) broke, or null for any other error. */
export function uniqueViolation(error: unknown): string | null {
  const cause = error instanceof Error && 'cause' in error ? error.cause : error
  if (typeof cause !== 'object' || cause === null || !('code' in cause) || cause.code !== '23505') return null
  return 'constraint' in cause && typeof cause.constraint === 'string' ? cause.constraint : ''
}
