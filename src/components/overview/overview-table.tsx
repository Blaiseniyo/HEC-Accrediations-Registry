import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowRight, Eye, Pencil } from 'lucide-react'
import { openOnRowClick, ownershipLabels } from '@/components/institutions/institutions-table'
import { type PillTone, StatusPill } from '@/components/status-pill'
import { Button } from '@/components/ui/button'
import { formatDate } from '@/lib/dates'
import type { DueStatus } from '@/lib/review'
import { cn } from '@/lib/utils'
import type { OverviewInstitution } from '@/server/overview'

const reviewTone: Record<DueStatus, PillTone> = {
  overdue: 'danger',
  due_soon: 'warning',
  not_yet_due: 'success',
  no_date: 'neutral',
}

type Props = { rows: OverviewInstitution[]; canOpen: boolean; canEdit: boolean }

/** Institutions with the most overdue program reviews first (design 1.2). */
export function OverviewTable({ rows, canOpen, canEdit }: Props) {
  const navigate = useNavigate()
  return (
    <section className="rounded-xl border bg-card">
      <div className="flex items-center justify-between gap-3 px-[22px] pt-5 pb-3.5">
        <div>
          <h2 className="m-0 font-semibold text-base">Institutions</h2>
          {canOpen && (
            <p className="m-0 mt-0.5 text-muted-foreground text-small">
              Click a row or View to see the institution and all its programs
            </p>
          )}
        </div>
        {canOpen && (
          <Link
            to="/institutions"
            className="inline-flex items-center gap-1 font-medium text-primary text-sm hover:underline"
          >
            View all <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th className="w-[38%]">Institution</th>
              <th className="text-right">Programs</th>
              <th className="text-right">Program reviews overdue</th>
              <th className="text-right">Evidence issues</th>
              <th>Next institutional review</th>
              {canOpen && <th className="text-right">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((i) => {
              const short = i.acronym ?? i.name
              return (
                <tr
                  key={i.id}
                  className={cn(canOpen && 'cursor-pointer')}
                  onClick={
                    canOpen
                      ? openOnRowClick(() => navigate({ to: '/institutions/$id', params: { id: i.id } }))
                      : undefined
                  }
                >
                  <th scope="row">
                    <div className="font-medium">{i.name}</div>
                    <div className="font-normal text-muted-foreground text-xs">
                      {[i.acronym, ownershipLabels[i.ownership], i.mainCampus].filter(Boolean).join(' · ')}
                    </div>
                  </th>
                  <td className="text-right tabular-nums">{i.programCount}</td>
                  <td className={cn('text-right tabular-nums', i.overdueCount > 0 && 'font-semibold text-destructive')}>
                    {i.overdueCount}
                  </td>
                  <td className="text-right tabular-nums">{i.evidenceIssues}</td>
                  <td>
                    {i.nextReviewDate ? (
                      <StatusPill tone={reviewTone[i.reviewStatus]}>{formatDate(i.nextReviewDate)}</StatusPill>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  {canOpen && (
                    <td>
                      <div className="flex items-center justify-end gap-1.5">
                        <Button asChild variant="outline" size="sm" className="h-[30px] px-2.5 text-small">
                          <Link to="/institutions/$id" params={{ id: i.id }} aria-label={`View ${short}`}>
                            <Eye aria-hidden="true" />
                            View
                          </Link>
                        </Button>
                        {canEdit && (
                          <Button asChild variant="outline" size="icon" className="size-[30px]">
                            <Link to="/institutions/$id/edit" params={{ id: i.id }} aria-label={`Edit ${short}`}>
                              <Pencil aria-hidden="true" />
                            </Link>
                          </Button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
        {rows.length === 0 && (
          <p className="m-0 px-4 py-10 text-center text-muted-foreground text-sm">
            No institutions yet. Import data or add an institution.
          </p>
        )}
      </div>
    </section>
  )
}
