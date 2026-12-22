import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

type Props = { title: string; description?: string; children: ReactNode; className?: string }

/** A white card with a title and a two-column grid of fields, as in the design's forms. */
export function FormCard({ title, description, children, className }: Props) {
  return (
    <section className="rounded-xl border bg-card p-6">
      <h2 className="m-0 font-semibold text-base">{title}</h2>
      {description && <p className="m-0 mt-0.5 text-muted-foreground text-small">{description}</p>}
      <div className={cn('mt-[18px] grid gap-x-5 gap-y-[18px] sm:grid-cols-2', className)}>{children}</div>
    </section>
  )
}
