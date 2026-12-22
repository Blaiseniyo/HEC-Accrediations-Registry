import { Download, ExternalLink, FileText } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { getEvidenceDownload } from '@/server/evidence'

export type EvidenceFile = { id: string; fileName: string }

/** Asks for a 5-minute link only when needed, so links on the page never go stale. */
async function fileLink(fileId: string, mode: 'view' | 'download') {
  const result = await getEvidenceDownload({ data: { fileId, mode } })
  if (!result.ok) throw new Error(result.message)
  return result.url
}

const failed = (error: unknown, fallback: string) => toast.error(error instanceof Error ? error.message : fallback)

type ViewerProps = {
  file: EvidenceFile
  label: string
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Where focus goes back on close: the viewer has no trigger element to return to by itself. */
  returnFocus: () => void
}

/**
 * Shows a PDF in the browser's own viewer. The PDF is read straight from the store (RustFS) through a signed link
 * marked `inline`; it is served from the store's address, never the app's.
 */
export function EvidenceViewer({ file, label, open, onOpenChange, returnFocus }: ViewerProps) {
  const [viewUrl, setViewUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    let current = true
    setViewUrl(null)
    fileLink(file.id, 'view').then(
      (url) => current && setViewUrl(url),
      (error) => {
        if (!current) return
        onOpenChange(false)
        failed(error, 'The file could not be opened. Try again.')
      },
    )
    return () => {
      current = false
    }
  }, [open, file.id, onOpenChange])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          returnFocus()
        }}
        className="flex h-[min(90vh,960px)] flex-col gap-3 p-4 sm:max-w-[min(92vw,1100px)]"
      >
        <div className="flex min-w-0 items-center gap-3 pr-8">
          <FileText aria-hidden="true" className="size-5 flex-none text-destructive" />
          <div className="min-w-0 flex-1">
            <DialogTitle className="truncate text-card-title">{file.fileName}</DialogTitle>
            <DialogDescription className="text-small">{label}</DialogDescription>
          </div>
          {viewUrl && (
            <Button asChild variant="outline" size="sm">
              <a href={viewUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink aria-hidden="true" />
                Open in new tab
              </a>
            </Button>
          )}
          <DownloadButton file={file} withText />
        </div>
        {viewUrl ? (
          <iframe title={file.fileName} src={viewUrl} className="min-h-0 w-full flex-1 rounded-md border bg-muted" />
        ) : (
          <Skeleton className="flex-1 rounded-md" />
        )}
      </DialogContent>
    </Dialog>
  )
}

export function DownloadButton({
  file,
  withText = false,
  className,
}: {
  file: EvidenceFile
  withText?: boolean
  className?: string
}) {
  const [busy, setBusy] = useState(false)

  async function download() {
    setBusy(true)
    try {
      window.location.assign(await fileLink(file.id, 'download'))
    } catch (error) {
      failed(error, 'The file could not be downloaded. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size={withText ? 'sm' : 'icon'}
      disabled={busy}
      onClick={() => void download()}
      className={cn(!withText && 'size-8', className)}
      aria-label={withText ? undefined : `Download ${file.fileName}`}
      title={withText ? undefined : 'Download'}
    >
      <Download aria-hidden="true" />
      {withText && 'Download'}
    </Button>
  )
}
