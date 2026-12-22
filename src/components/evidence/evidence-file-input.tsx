import { FileUp } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { evidenceFileProblem } from '@/lib/evidence'
import { cn } from '@/lib/utils'

type Props = {
  label: string
  /** The stored file, if there is one. */
  current: { fileName: string } | null
  /** A file chosen in this form, uploaded when the form is saved. */
  pending: File | null
  onChange: (file: File | null) => void
}

/** Drop zone ("Drop the PDF here or browse"), or the file with Replace once there is one (designs 2.3–3.3). */
export function EvidenceFileInput({ label, current, pending, onChange }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const errorId = useId()
  const [error, setError] = useState<string>()
  const [dragging, setDragging] = useState(false)

  function choose(file: File | undefined) {
    if (!file) return
    const problem = evidenceFileProblem(file)
    setError(problem ?? undefined)
    if (!problem) onChange(file)
  }

  const shown = pending?.name ?? current?.fileName
  const browse = () => inputRef.current?.click()

  return (
    <div className="flex flex-col gap-1.5">
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        tabIndex={-1}
        aria-label={`${label}: choose a PDF`}
        onChange={(e) => {
          choose(e.target.files?.[0])
          e.target.value = '' // so choosing the same file again still fires
        }}
      />
      {shown ? (
        <div className="flex items-center gap-2.5 rounded-lg border bg-card px-3 py-2.5">
          <div
            aria-hidden="true"
            className="flex h-[34px] w-[30px] flex-none items-center justify-center rounded-[5px] bg-destructive-soft font-semibold text-[9px] text-destructive"
          >
            PDF
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium text-small">{shown}</div>
            {pending && <div className="text-muted-foreground text-xs">Uploaded when you save</div>}
          </div>
          {pending && (
            <button
              type="button"
              className="font-medium text-muted-foreground text-small hover:underline"
              onClick={() => onChange(null)}
              aria-label={`Undo the new ${label} file`}
            >
              Undo
            </button>
          )}
          <button
            type="button"
            className="font-medium text-primary text-small hover:underline"
            onClick={browse}
            aria-label={`Replace the ${label} file`}
          >
            Replace
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={browse}
          aria-label={`${label}: drop the PDF here or browse`}
          aria-describedby={error ? errorId : undefined}
          className={cn(
            'flex w-full items-center justify-center gap-2 rounded-lg border-[1.5px] border-input border-dashed bg-card p-3.5 text-muted-foreground text-small',
            dragging && 'border-primary bg-primary-soft',
          )}
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            choose(e.dataTransfer.files[0])
          }}
        >
          <FileUp aria-hidden="true" className="size-4" />
          <span>
            Drop the PDF here or{' '}
            <span className="font-medium text-primary underline-offset-2 hover:underline">browse</span>
          </span>
        </button>
      )}
      {error && (
        <p id={errorId} role="alert" className="m-0 text-destructive text-small">
          {error}
        </p>
      )}
    </div>
  )
}
