import type { ReactNode } from 'react'

type Props = { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }

export function PageHeader({ title, subtitle, actions, eyebrow }: Props) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow}
        <h1 className="m-0 text-page-title">{title}</h1>
        {subtitle && <p className="mt-1 text-muted-foreground text-small">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
