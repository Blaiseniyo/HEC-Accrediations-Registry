import { type PillTone, StatusPill } from '@/components/status-pill'
import { type EvidenceVerdict, verdictShortLabels } from '@/lib/evidence'

const textStyles: Record<EvidenceVerdict, string> = {
  yes: 'font-semibold text-success',
  no: 'font-semibold text-destructive',
  not_provided: 'font-medium text-warning',
}
const tones: Record<EvidenceVerdict, PillTone> = { yes: 'success', no: 'danger', not_provided: 'warning' }

/** An evidence answer in a table cell. Empty means nobody has answered yet. */
export function VerdictText({ verdict }: { verdict: EvidenceVerdict | null }) {
  if (!verdict) return <span className="text-muted-foreground">—</span>
  return <span className={textStyles[verdict]}>{verdictShortLabels[verdict]}</span>
}

export function VerdictPill({ verdict }: { verdict: EvidenceVerdict | null }) {
  if (!verdict) return <StatusPill tone="neutral">Not checked</StatusPill>
  return <StatusPill tone={tones[verdict]}>{verdictShortLabels[verdict]}</StatusPill>
}
