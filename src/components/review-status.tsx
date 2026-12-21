import { type PillTone, StatusPill } from '@/components/status-pill'
import { formatDate, type IsoDate } from '@/lib/dates'
import { type ReviewStatus, reviewStatusLabels } from '@/lib/review'
import { cn } from '@/lib/utils'

const tones: Record<ReviewStatus, PillTone> = {
  not_approved: 'neutral',
  no_date: 'neutral',
  overdue: 'danger',
  due_soon: 'warning',
  not_yet_due: 'success',
}

// Tables use the short "Due soon"; the full wording is kept for legends and filters.
const shortLabels: Record<ReviewStatus, string> = { ...reviewStatusLabels, due_soon: 'Due soon' }

export function ReviewStatusPill({ status }: { status: ReviewStatus }) {
  return <StatusPill tone={tones[status]}>{shortLabels[status]}</StatusPill>
}

/** A review date, in red when it has passed. */
export function ReviewDate({
  date,
  overdue,
  className,
}: {
  date: IsoDate | null
  overdue: boolean
  className?: string
}) {
  if (!date) return <span className="text-muted-foreground">—</span>
  return <span className={cn(overdue && 'font-medium text-destructive', className)}>{formatDate(date)}</span>
}
