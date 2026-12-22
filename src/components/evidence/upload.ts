import { useState } from 'react'
import { type EvidenceKind, evidenceFileProblem } from '@/lib/evidence'
import { confirmEvidenceUpload, requestEvidenceUpload } from '@/server/evidence'

/** Uploads one PDF: upload URL from the server, PUT straight to storage, then the server checks and records it. */
export async function uploadEvidence(ownerId: string, kind: EvidenceKind, file: File): Promise<string | null> {
  const problem = evidenceFileProblem(file)
  if (problem) return problem
  try {
    const request = await requestEvidenceUpload({ data: { ownerId, kind, fileName: file.name, sizeBytes: file.size } })
    if (!request.ok) return request.message
    const put = await fetch(request.url, { method: 'PUT', body: file, headers: { 'Content-Type': 'application/pdf' } })
    if (!put.ok) return 'The file could not be stored. Try again.'
    const confirm = await confirmEvidenceUpload({
      data: { ownerId, kind, fileId: request.fileId, fileName: file.name },
    })
    return confirm.ok ? null : confirm.message
  } catch (error) {
    return error instanceof Error ? error.message : 'The file could not be uploaded. Try again.'
  }
}

/**
 * Files chosen in a form are kept here and uploaded after the record is saved,
 * because a new record has no id to store them under until then.
 */
export function usePendingEvidence() {
  const [files, setFiles] = useState<Partial<Record<EvidenceKind, File>>>({})

  function setFile(kind: EvidenceKind, file: File | null) {
    setFiles((current) => {
      const next = { ...current }
      if (file) next[kind] = file
      else delete next[kind]
      return next
    })
  }

  /** Uploads every chosen file; returns one message per file that failed. */
  async function uploadAll(ownerId: string, labels: Record<EvidenceKind, string>): Promise<string[]> {
    const entries = Object.entries(files) as [EvidenceKind, File][]
    const results = await Promise.all(
      entries.map(async ([kind, file]) => {
        const error = await uploadEvidence(ownerId, kind, file)
        return error ? `${labels[kind]}: ${error}` : null
      }),
    )
    return results.filter((message) => message !== null)
  }

  return { files, setFile, hasFiles: Object.keys(files).length > 0, uploadAll }
}
