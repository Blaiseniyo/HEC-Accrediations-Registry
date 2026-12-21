import { Link } from '@tanstack/react-router'
import { Pencil, Plus } from 'lucide-react'
import { StatusPill } from '@/components/status-pill'
import { Button } from '@/components/ui/button'
import { VerdictPill } from '@/components/verdict'
import { formatDate } from '@/lib/dates'
import { type EvidenceVerdict, evidenceLabels } from '@/lib/evidence'
import { cn } from '@/lib/utils'
import type { InstitutionDetail } from '@/server/institutions'
import { institutionInitials, ownershipLabels } from './institutions-table'

type Props = { institution: InstitutionDetail; canEdit: boolean; canAddProgram: boolean }

/** Header card of the institution page: identity, actions, key dates and the two evidence slots. */
export function InstitutionSummary({ institution: i, canEdit, canAddProgram }: Props) {
  const overdue = i.reviewStatus === 'overdue'
  return (
    <section className="flex flex-col gap-5 rounded-xl border bg-card p-6">
      <div className="flex flex-wrap items-center gap-4">
        <div
          aria-hidden="true"
          className="flex h-14 min-w-14 items-center justify-center rounded-xl bg-primary px-2 font-semibold text-card-title text-primary-foreground"
        >
          {i.acronym ?? institutionInitials(i.name)}
        </div>
        <div className="min-w-60 flex-1">
          <h1 className="m-0 text-page-title">{i.name}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <StatusPill tone="success">Accredited institution</StatusPill>
            <span className="whitespace-nowrap rounded-full border px-2.5 py-0.5 font-medium text-xs">
              {ownershipLabels[i.ownership]}
            </span>
            {i.mainCampus && <span className="text-muted-foreground text-small">{i.mainCampus}</span>}
          </div>
        </div>
        {(canEdit || canAddProgram) && (
          <div className="flex flex-wrap gap-2.5">
            {canEdit && (
              <Button asChild variant="outline">
                <Link to="/institutions/$id/edit" params={{ id: i.id }}>
                  <Pencil aria-hidden="true" />
                  Edit institution
                </Link>
              </Button>
            )}
            {canAddProgram && (
              <Button asChild>
                <Link to="/institutions/$id/programs/new" params={{ id: i.id }}>
                  <Plus aria-hidden="true" />
                  Add program
                </Link>
              </Button>
            )}
          </div>
        )}
      </div>

      <dl className="m-0 grid grid-cols-2 gap-4 border-border-subtle border-t pt-[18px] sm:grid-cols-3 lg:grid-cols-5">
        <Figure label="Date of institution accreditation">{formatDate(i.accreditationDate)}</Figure>
        <Figure label="Last institutional review" muted={!i.lastReviewDate}>
          {formatDate(i.lastReviewDate, 'Not recorded')}
        </Figure>
        <Figure label="Next institutional review" danger={overdue}>
          {formatDate(i.nextReviewDate)}
          {overdue && <span className="sr-only"> (overdue)</span>}
        </Figure>
        <Figure label="Accredited programs">{i.programCount}</Figure>
        <Figure label="Program reviews overdue" danger={i.overdueCount > 0}>
          {i.overdueCount}
        </Figure>
      </dl>

      <div className="grid gap-3 md:grid-cols-2">
        <EvidenceSlot
          label={evidenceLabels.institution_accreditation}
          file={i.accreditationFile}
          verdict={i.accreditationEvidence}
        />
        <EvidenceSlot
          label={evidenceLabels.institution_last_review}
          file={i.lastReviewFile}
          verdict={i.lastReviewEvidence}
          emptyText={i.lastReviewDate ? undefined : 'No review recorded'}
        />
      </div>
    </section>
  )
}

type FigureProps = { label: string; children: React.ReactNode; muted?: boolean; danger?: boolean }

function Figure({ label, children, muted, danger }: FigureProps) {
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

type SlotProps = { label: string; file: string | null; verdict: EvidenceVerdict | null; emptyText?: string }

// File links (presigned downloads) arrive with evidence files in step 08; the name is shown until then.
function EvidenceSlot({ label, file, verdict, emptyText = 'No file uploaded yet' }: SlotProps) {
  return (
    <div className="flex items-center gap-3 rounded-[10px] border px-3.5 py-3">
      <div className="min-w-0 flex-1">
        <div className="font-medium text-small">{label}</div>
        <div className="truncate text-muted-foreground text-xs">{file ?? emptyText}</div>
      </div>
      <VerdictPill verdict={verdict} />
    </div>
  )
}
