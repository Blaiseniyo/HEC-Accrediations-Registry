/** TanStack Form reports Zod issues as objects and custom errors as strings; show the first one. */
export function firstError(errors: readonly unknown[]): string | undefined {
  for (const error of errors) {
    if (typeof error === 'string') return error
    if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string')
      return error.message
  }
  return undefined
}

export function FieldError({ id, errors }: { id: string; errors: readonly unknown[] }) {
  const message = firstError(errors)
  if (!message) return null
  return (
    <p id={id} className="mt-1.5 text-destructive text-small">
      {message}
    </p>
  )
}
