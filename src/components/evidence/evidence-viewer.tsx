import { Download, ExternalLink, FileText } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { getEvidenceDownload } from '@/server/evidence'

type File = { id: string; fileName: string }

/** Asks for a 5-minute link only when needed, so links on the page never go stale. */
async function fileLink(fileId: string, mode: 'view' | 'download') {
  const result = await getEvidenceDownload({ data: { fileId, mode } })
  if (!result.ok) throw new Error(result.message)
  return result.url
}

const failed = (error: unknown, fallback: string) => toast.error(error instanceof Error ? error.message : fallback)

/**
 * The evidence file name, which opens the PDF in a viewer, and a download button. The PDF is read straight from
 * the store (RustFS) through a signed link; it is served from the store's address, never the app's.
 */
export function EvidenceFileLinks({ file, label }: { file: File; label: string }) {
  const [viewUrl, setViewUrl] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)

  async function view() {
    setOpen(true)
    setViewUrl(null)
    try {
      setViewUrl(await fileLink(file.id, 'view'))
    } catch (error) {
      setOpen(false)
      failed(error, 'The file could not be opened. Try again.')
    }
  }

  return (
    <>
      <div className="flex max-w-full items-center gap-1.5">
        <button
          ref={opener}
          type="button"
          onClick={() => void view()}
          className="truncate text-left text-primary text-xs hover:underline"
          aria-label={`View ${file.fileName}`}
        >
          {file.fileName}
        </button>
        <DownloadButton file={file} />
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          // Back to the file name on close: the dialog has no trigger element to return to by itself.
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            opener.current?.focus()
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
    </>
  )
}

function DownloadButton({ file, withText = false }: { file: File; withText?: boolean }) {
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

  if (withText)
    return (
      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void download()}>
        <Download aria-hidden="true" />
        Download
      </Button>
    )
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => void download()}
      className="flex-none rounded p-0.5 text-primary hover:bg-primary-soft disabled:opacity-60"
      aria-label={`Download ${file.fileName}`}
    >
      <Download aria-hidden="true" className="size-3.5" />
    </button>
  )
}
