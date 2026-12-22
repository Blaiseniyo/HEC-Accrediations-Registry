import { EvidenceFileLinks } from '@/components/evidence/evidence-viewer'
import { VerdictPill } from '@/components/verdict'
import type { EvidenceVerdict } from '@/lib/evidence'

type Props = {
  label: string
  file: { id: string; fileName: string } | null
  verdict: EvidenceVerdict | null
  emptyText?: string
}

/** One evidence slot on a record page: the file (if any: view it or download it) and the verdict badge. */
export function EvidenceSlot({ label, file, verdict, emptyText = 'No file uploaded yet' }: Props) {
  return (
    <div className="flex items-center gap-3 rounded-[10px] border px-3.5 py-3">
      {file && (
        <div
          aria-hidden="true"
          className="flex h-10 w-9 flex-none items-center justify-center rounded-md bg-destructive-soft font-semibold text-[10px] text-destructive"
        >
          PDF
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="font-medium text-small">{label}</div>
        {file ? (
          <EvidenceFileLinks file={file} label={label} />
        ) : (
          <div className="truncate text-muted-foreground text-xs">{emptyText}</div>
        )}
      </div>
      <VerdictPill verdict={verdict} />
    </div>
  )
}
