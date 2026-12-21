import { Link } from '@tanstack/react-router'
import { Calculator, List, Pencil } from 'lucide-react'
import { EvidenceSlot } from '@/components/evidence-slot'
import { ReviewStatusPill } from '@/components/review-status'
import { Button } from '@/components/ui/button'
import { formatDate } from '@/lib/dates'
import { evidenceLabels } from '@/lib/evidence'
import { PROGRAM_REVIEW_EXTRA_YEARS, programBasisDate } from '@/lib/review'
import { cn } from '@/lib/utils'
import type { ProgramDetail } from '@/server/programs'

const years = (n: number) => `${n} ${n === 1 ? 'year' : 'years'}`
const yesNo = (value: boolean | null) => (value === null ? 'Not recorded' : value ? 'Yes' : 'No')

export function ProgramHeader({ program: p, canEdit }: { program: ProgramDetail; canEdit: boolean }) {
  const short = p.institution.acronym ?? p.institution.name
  return (
    <section className="flex flex-wrap items-start gap-4 rounded-xl border bg-card p-6">
      <div className="min-w-[280px] flex-1">
        <div className="mb-2.5 flex flex-wrap gap-2">
          <ReviewStatusPill status={p.status} />
          <OutlinePill>
            Level {p.level} · {p.levelName}
          </OutlinePill>
          <OutlinePill>{years(p.durationYears)}</OutlinePill>
        </div>
        <h1 className="m-0 text-page-title">{p.name}</h1>
        <p className="m-0 mt-1.5 text-muted-foreground text-sm">
          {p.institution.name}
          {p.institution.acronym && ` (${p.institution.acronym})`}
        </p>
      </div>
      <div className="flex flex-wrap gap-2.5">
        <Button asChild variant="outline">
          <Link to="/institutions/$id" params={{ id: p.institution.id }}>
            <List aria-hidden="true" />
            All {short} programs
          </Link>
        </Button>
        {canEdit && (
          <Button asChild>
            <Link to="/programs/$id/edit" params={{ id: p.id }}>
              <Pencil aria-hidden="true" />
              Edit program
            </Link>
          </Button>
        )}
      </div>
    </section>
  )
}

function OutlinePill({ children }: { children: React.ReactNode }) {
  return <span className="whitespace-nowrap rounded-full border px-2.5 py-0.5 font-medium text-xs">{children}</span>
}

export function AccreditationRecord({ program: p }: { program: ProgramDetail }) {
  const basis = programBasisDate(p)
  const overdue = p.status === 'overdue'
  return (
    <section className="rounded-xl border bg-card p-[22px]">
      <h2 className="m-0 mb-[18px] font-semibold text-base">Accreditation record</h2>
      <dl className="m-0 grid grid-cols-2 gap-5 sm:grid-cols-3">
        <Item label="First accreditation date" muted={!p.firstAccreditationDate}>
          {formatDate(p.firstAccreditationDate, 'Not provided')}
        </Item>
        <Item label="Last date of revision approval" muted={!p.lastRevisionApprovalDate}>
          {formatDate(p.lastRevisionApprovalDate, 'Not yet revised')}
        </Item>
        <Item label="Program duration">{years(p.durationYears)}</Item>
        <Item label="Revision basis date" muted={!basis}>
          {formatDate(basis, 'No date')}
        </Item>
        <Item label="Next review" muted={!p.nextReviewDate} danger={overdue}>
          {formatDate(p.nextReviewDate, 'Cannot be calculated')}
          {overdue && <span className="sr-only"> (overdue)</span>}
        </Item>
        <Item label="Revision submitted / scheduled">{yesNo(p.revisionSubmitted)}</Item>
      </dl>
      <p className="m-0 mt-[18px] flex items-center gap-2.5 rounded-lg bg-accent px-3 py-2.5 text-secondary-foreground text-small">
        <Calculator className="size-4 flex-none text-primary" aria-hidden="true" />
        {basis && p.nextReviewDate
          ? `Next review = ${formatDate(basis)} + (${years(p.durationYears)} + ${PROGRAM_REVIEW_EXTRA_YEARS}) = ${formatDate(p.nextReviewDate)}`
          : 'The next review cannot be calculated until an accreditation date is recorded.'}
      </p>
    </section>
  )
}

type ItemProps = { label: string; children: React.ReactNode; muted?: boolean; danger?: boolean }

function Item({ label, children, muted, danger }: ItemProps) {
  return (
    <div>
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd
        className={cn(
          'm-0 mt-1 font-semibold text-card-title tabular-nums',
          muted && 'text-muted-foreground',
          danger && 'text-destructive',
        )}
      >
        {children}
      </dd>
    </div>
  )
}

/** Three points only, as the PRD asks: Accredited, Last review, Next review. */
export function Timeline({ program: p }: { program: ProgramDetail }) {
  const points = [
    { label: 'Accredited', date: p.firstAccreditationDate, empty: 'Not provided', dot: 'bg-primary' },
    {
      label: 'Last review',
      date: p.lastRevisionApprovalDate,
      empty: 'Not yet reviewed',
      dot: p.lastRevisionApprovalDate ? 'bg-primary' : 'border-2 border-muted-foreground/60 bg-card',
    },
    {
      label: 'Next review',
      date: p.nextReviewDate,
      empty: 'Not set',
      dot: p.status === 'overdue' ? 'bg-destructive' : 'bg-brand-yellow',
    },
  ]
  return (
    <section className="rounded-xl border bg-card p-[22px]">
      <h2 className="m-0 mb-[18px] font-semibold text-base">Timeline</h2>
      <ol className="relative m-0 grid list-none grid-cols-3 p-0">
        <span aria-hidden="true" className="absolute top-1.5 right-1/3 left-1.5 h-0.5 bg-border" />
        {points.map((point) => (
          <li key={point.label} className="relative pr-3">
            <span aria-hidden="true" className={cn('mb-3 block size-3.5 rounded-full', point.dot)} />
            <div className="text-muted-foreground text-xs">{point.label}</div>
            <div className={cn('mt-0.5 font-semibold text-card-title', !point.date && 'text-muted-foreground')}>
              {formatDate(point.date, point.empty)}
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

export function ProgramEvidence({ program: p }: { program: ProgramDetail }) {
  return (
    <section className="flex flex-col gap-2.5 rounded-xl border bg-card p-[22px]">
      <h2 className="m-0 mb-2 font-semibold text-base">Evidence</h2>
      <EvidenceSlot label={evidenceLabels.program_evidence_1} file={p.evidence1File} verdict={p.evidence1Correct} />
      <EvidenceSlot label={evidenceLabels.program_evidence_2} file={p.evidence2File} verdict={p.evidence2Correct} />
      {p.evidenceIssueDetail && (
        <p className="m-0 rounded-lg bg-warning-soft px-3 py-2.5 text-small text-warning">
          <span className="font-medium">Evidence issue detail: </span>
          {p.evidenceIssueDetail}
        </p>
      )}
    </section>
  )
}
