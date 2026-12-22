import { Eye } from 'lucide-react'
import { useCallback, useRef, useState } from 'react'
import { DownloadButton, type EvidenceFile, EvidenceViewer } from '@/components/evidence/evidence-viewer'
import { VerdictPill } from '@/components/verdict'
import type { EvidenceVerdict } from '@/lib/evidence'

type Props = {
  label: string
  file: EvidenceFile | null
  verdict: EvidenceVerdict | null
  emptyText?: string
}

const pdfBadge = (
  <div
    aria-hidden="true"
    className="flex h-10 w-9 flex-none items-center justify-center rounded-md bg-destructive-soft font-semibold text-[10px] text-destructive"
  >
    PDF
  </div>
)

/**
 * One evidence slot on a record page: the verdict badge and, when a file is uploaded, a tile that opens it in the
 * viewer anywhere it is clicked. The download button sits above that click area, so it still downloads.
 */
export function EvidenceSlot({ label, file, verdict, emptyText = 'No file uploaded yet' }: Props) {
  const [viewing, setViewing] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)
  const returnFocus = useCallback(() => opener.current?.focus(), [])

  if (!file)
    return (
      <div className="flex items-center gap-3 rounded-[10px] border px-3.5 py-3">
        <div className="min-w-0 flex-1">
          <div className="font-medium text-small">{label}</div>
          <div className="truncate text-muted-foreground text-xs">{emptyText}</div>
        </div>
        <VerdictPill verdict={verdict} />
      </div>
    )

  return (
    <div className="group relative flex items-start gap-3 rounded-[10px] border px-3.5 py-3 transition-colors focus-within:border-primary hover:border-primary hover:bg-accent">
      {pdfBadge}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-start justify-between gap-2">
          <div className="font-medium text-small">{label}</div>
          <VerdictPill verdict={verdict} />
        </div>
        <div className="flex items-center gap-2">
          {/* Its ::after covers the whole tile: one real button, clickable everywhere, with a clear name. */}
          <button
            ref={opener}
            type="button"
            onClick={() => setViewing(true)}
            aria-label={`View ${file.fileName}`}
            className="min-w-0 flex-1 truncate text-left text-primary text-xs outline-none after:absolute after:inset-0 after:rounded-[10px] after:content-[''] group-hover:underline focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            {file.fileName}
          </button>
          <span
            aria-hidden="true"
            className="flex h-7 flex-none items-center gap-1 rounded-md border bg-card px-2 font-medium text-primary text-xs group-hover:border-primary"
          >
            <Eye className="size-3.5" />
            View
          </span>
          <DownloadButton file={file} className="relative z-10 size-7 text-primary" />
        </div>
      </div>
      <EvidenceViewer file={file} label={label} open={viewing} onOpenChange={setViewing} returnFocus={returnFocus} />
    </div>
  )
}
