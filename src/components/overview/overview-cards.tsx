import { type ReviewStatus, reviewStatusLabels } from '@/lib/review'
import { cn } from '@/lib/utils'
import type { Overview } from '@/server/overview'

type StatProps = { label: string; value: number; note: string; accent?: 'danger' | 'warning' }

/** A figure card; "danger" and "warning" cards get the coloured top edge of the design. */
export function StatCard({ label, value, note, accent }: StatProps) {
  return (
    <section
      className={cn(
        'flex flex-col gap-1 rounded-xl border bg-card px-5 py-[18px]',
        accent === 'danger' && 'border-t-[3px] border-t-destructive',
        accent === 'warning' && 'border-t-[3px] border-t-brand-yellow',
      )}
    >
      <h2 className="m-0 font-medium text-secondary-foreground text-sm">{label}</h2>
      <p className={cn('m-0 text-stat tabular-nums', accent === 'danger' && 'text-destructive')}>{value}</p>
      <p className="m-0 text-muted-foreground text-small">{note}</p>
    </section>
  )
}

// Legend order of the design: from healthy to needing attention.
const statusOrder: ReviewStatus[] = ['not_yet_due', 'due_soon', 'overdue', 'no_date', 'not_approved']
const statusColour: Record<ReviewStatus, string> = {
  not_yet_due: 'bg-success',
  due_soon: 'bg-brand-yellow',
  overdue: 'bg-destructive',
  no_date: 'bg-neutral',
  not_approved: 'bg-input',
}

const percent = (part: number, total: number) => (total ? Math.round((part / total) * 100) : 0)

export function ReviewStatusCard({ byStatus, total }: { byStatus: Overview['byStatus']; total: number }) {
  const description = statusOrder.map((s) => `${reviewStatusLabels[s]} ${byStatus[s]}`).join(', ')
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-[22px]">
      <div>
        <h2 className="m-0 font-semibold text-base">Program review status</h2>
        <p className="m-0 mt-0.5 text-muted-foreground text-small">
          Next review = last approval + (program duration + 2) years
        </p>
      </div>
      <div
        role="img"
        aria-label={`Programs by review status: ${description}`}
        className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-muted"
      >
        {statusOrder.map((s) =>
          byStatus[s] > 0 ? (
            <div key={s} className={statusColour[s]} style={{ flexGrow: byStatus[s], flexBasis: 0 }} />
          ) : null,
        )}
      </div>
      <ul className="m-0 flex list-none flex-col gap-2 p-0 text-sm">
        {statusOrder.map((s) => (
          <li key={s} className="flex items-center gap-2.5">
            <span aria-hidden="true" className={cn('size-2.5 flex-none rounded-[3px]', statusColour[s])} />
            <span className="flex-1">{reviewStatusLabels[s]}</span>
            <span className="w-10 text-right font-semibold tabular-nums">{byStatus[s]}</span>
            <span className="w-12 text-right text-muted-foreground tabular-nums">{percent(byStatus[s], total)}%</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Short level names, as in the design ("Bachelor's (Hons)"). */
const shortName = (name: string) => name.replace('(Honours)', '(Hons)')

export function LevelCard({ byLevel }: { byLevel: Overview['byLevel'] }) {
  const max = Math.max(1, ...byLevel.map((l) => l.count))
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-[22px]">
      <div>
        <h2 className="m-0 font-semibold text-base">Programs by level</h2>
        <p className="m-0 mt-0.5 text-muted-foreground text-small">Rwanda Qualifications Framework (RQF)</p>
      </div>
      <ul className="m-0 flex list-none flex-col gap-3 p-0 text-sm">
        {byLevel.map((l) => (
          <li key={l.level} className="flex items-center gap-4">
            <span className="w-[190px] flex-none">
              <b className="font-semibold">Level {l.level}</b>{' '}
              <span className="text-secondary-foreground">{shortName(l.name)}</span>
            </span>
            <span aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-secondary">
              <span className="block h-full rounded-full bg-primary" style={{ width: `${(l.count / max) * 100}%` }} />
            </span>
            <span className="w-10 text-right font-semibold tabular-nums">{l.count}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
