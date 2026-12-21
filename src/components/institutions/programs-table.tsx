import { Link, useNavigate } from '@tanstack/react-router'
import { Eye, Pencil } from 'lucide-react'
import { useState } from 'react'
import { ReviewDate, ReviewStatusPill } from '@/components/review-status'
import { SearchBox } from '@/components/search-box'
import { SegmentedFilter } from '@/components/segmented-filter'
import { Button } from '@/components/ui/button'
import { VerdictText } from '@/components/verdict'
import { formatDate } from '@/lib/dates'
import { evidenceLabels } from '@/lib/evidence'
import { PROGRAM_REVIEW_EXTRA_YEARS } from '@/lib/review'
import type { ProgramRow } from '@/server/institutions'
import { openOnRowClick } from './institutions-table'

const filters = {
  all: { label: 'All', test: () => true },
  overdue: { label: 'Overdue', test: (p: ProgramRow) => p.status === 'overdue' },
  bachelor: { label: "Bachelor's", test: (p: ProgramRow) => p.level === 8 },
  master: { label: "Master's", test: (p: ProgramRow) => p.level === 9 },
} as const
type Filter = keyof typeof filters

type Props = { programs: ProgramRow[]; canEdit: boolean }

export function ProgramsTable({ programs, canEdit }: Props) {
  const navigate = useNavigate()
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const term = search.trim().toLowerCase()
  const shown = programs.filter((p) => filters[filter].test(p) && p.name.toLowerCase().includes(term))
  const options = (Object.keys(filters) as Filter[]).map((value) => ({
    value,
    label: filters[value].label,
    count: programs.filter(filters[value].test).length,
  }))

  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
        <div>
          <h2 className="m-0 font-semibold text-base">Accredited programs</h2>
          <p className="m-0 mt-0.5 text-muted-foreground text-small">Click a row or View to open a program</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <SegmentedFilter label="Show" options={options} value={filter} onChange={setFilter} />
          <SearchBox label="Search programs" value={search} onChange={setSearch} className="w-[220px]" />
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="data-table min-w-[1060px]">
          <thead>
            <tr>
              <th scope="col" className="w-[26%]">
                Program
              </th>
              <th scope="col" className="w-[10%]">
                Level · duration
              </th>
              <th scope="col" className="w-[9%]">
                First accredited
              </th>
              <th scope="col" className="w-[9%]">
                Last date of revision approval
              </th>
              <th scope="col" className="w-[9%]">
                Next review
              </th>
              <th scope="col" className="w-[10%]">
                Status
              </th>
              <th scope="col" className="w-[6%] text-center">
                Evidence 1 correct?
              </th>
              <th scope="col" className="w-[6%] text-center">
                Evidence 2 correct?
              </th>
              <th scope="col" className="w-[12%] text-right">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => (
              <tr
                key={p.id}
                className="cursor-pointer"
                onClick={openOnRowClick(() => navigate({ to: '/programs/$id', params: { id: p.id } }))}
              >
                <th scope="row" className="font-medium">
                  <Link to="/programs/$id" params={{ id: p.id }} className="text-foreground no-underline">
                    {p.name}
                  </Link>
                  {p.latestComment && (
                    <span className="mt-0.5 line-clamp-2 block font-normal text-muted-foreground text-xs">
                      {p.latestComment}
                    </span>
                  )}
                </th>
                <td className="whitespace-nowrap">
                  L{p.level} · {p.durationYears} {p.durationYears === 1 ? 'yr' : 'yrs'}
                </td>
                <td className="whitespace-nowrap">{formatDate(p.firstAccreditationDate, '—')}</td>
                <td className="whitespace-nowrap">
                  {formatDate(p.lastRevisionApprovalDate) || <span className="text-muted-foreground">Never</span>}
                </td>
                <td className="whitespace-nowrap">
                  {/* A not-approved program has no review to wait for, as in the design. */}
                  <ReviewDate
                    date={p.status === 'not_approved' ? null : p.nextReviewDate}
                    overdue={p.status === 'overdue'}
                  />
                </td>
                <td>
                  <ReviewStatusPill status={p.status} />
                </td>
                <td className="text-center">
                  <VerdictText verdict={p.evidence1Correct} />
                </td>
                <td className="text-center">
                  <VerdictText verdict={p.evidence2Correct} />
                </td>
                <td>
                  <div className="flex items-center justify-end gap-1.5">
                    <Button asChild variant="outline" size="sm" className="h-[30px] px-2.5 text-small">
                      <Link to="/programs/$id" params={{ id: p.id }} aria-label={`View ${p.name}`}>
                        <Eye aria-hidden="true" />
                        View
                      </Link>
                    </Button>
                    {canEdit && (
                      <Button asChild variant="outline" size="icon" className="size-[30px]">
                        <Link to="/programs/$id/edit" params={{ id: p.id }} aria-label={`Edit ${p.name}`}>
                          <Pencil aria-hidden="true" />
                        </Link>
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && (
          <p className="m-0 px-4 py-10 text-center text-muted-foreground text-sm">
            {programs.length === 0 ? 'No programs recorded for this institution yet.' : 'No programs match.'}
          </p>
        )}
      </div>
      <div className="border-t px-5 py-3 text-muted-foreground text-xs leading-relaxed">
        {evidenceLabels.program_evidence_1} · {evidenceLabels.program_evidence_2}
        <br />
        Next review = last date of revision approval (or first accreditation date) + (duration +{' '}
        {PROGRAM_REVIEW_EXTRA_YEARS}) years.
      </div>
    </section>
  )
}
