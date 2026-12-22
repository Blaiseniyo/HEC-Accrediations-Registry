import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { FieldError, firstError } from './field-error'

type Props = {
  id: string
  label: string
  required?: boolean
  hint?: string
  errors?: readonly unknown[]
  wide?: boolean
  children: ReactNode
}

/** Label, control, hint and error for one form field. The control gets `id` and should set aria-describedby via `describedBy(id, errors)`. */
export function FormField({ id, label, required, hint, errors = [], wide, children }: Props) {
  return (
    <div className={cn('min-w-0', wide && 'sm:col-span-2')}>
      <label htmlFor={id} className="mb-1.5 block font-medium text-sm">
        {label}
        {required && (
          <span className="text-destructive" aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="m-0 mt-1.5 text-muted-foreground text-xs leading-snug">
          {hint}
        </p>
      )}
      <FieldError id={`${id}-error`} errors={errors} />
    </div>
  )
}

/** aria attributes linking a control to its hint and error. */
export function describedBy(id: string, errors: readonly unknown[], hint?: boolean) {
  const invalid = Boolean(firstError(errors))
  const ids = [hint && `${id}-hint`, invalid && `${id}-error`].filter(Boolean).join(' ')
  return { 'aria-invalid': invalid || undefined, 'aria-describedby': ids || undefined }
}
