import { Download } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { VerdictPill } from '@/components/verdict'
import type { EvidenceVerdict } from '@/lib/evidence'
import { getEvidenceDownload } from '@/server/evidence'

type Props = {
  label: string
  file: { id: string; fileName: string } | null
  verdict: EvidenceVerdict | null
  emptyText?: string
}

/** One evidence slot on a record page: the file (if any, downloadable) and the verdict badge. */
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
          <DownloadLink fileId={file.id} fileName={file.fileName} />
        ) : (
          <div className="truncate text-muted-foreground text-xs">{emptyText}</div>
        )}
      </div>
      <VerdictPill verdict={verdict} />
    </div>
  )
}

/** Asks for a 5-minute link only when clicked, so links on the page never go stale. */
function DownloadLink({ fileId, fileName }: { fileId: string; fileName: string }) {
  const [busy, setBusy] = useState(false)

  async function download() {
    setBusy(true)
    try {
      const result = await getEvidenceDownload({ data: { fileId } })
      if (result.ok) window.location.assign(result.url)
      else toast.error(result.message)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The file could not be downloaded. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => void download()}
      className="flex max-w-full items-center gap-1 text-left text-primary text-xs hover:underline disabled:opacity-60"
      aria-label={`Download ${fileName}`}
    >
      <span className="truncate">{fileName}</span>
      <Download aria-hidden="true" className="size-3 flex-none" />
    </button>
  )
}
