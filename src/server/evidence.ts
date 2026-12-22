import { createHash, randomUUID } from 'node:crypto'
import { createServerFn } from '@tanstack/react-start'
import { and, eq, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { db, type Tx } from '@/db'
import { writeAudit } from '@/db/audit'
import { uniqueViolation } from '@/db/errors'
import { evidenceFile, institution, program } from '@/db/schema'
import { AccessError, loadCurrentUser, requirePage } from '@/lib/access'
import { type ActionResult, refuse } from '@/lib/action-result'
import {
  type EvidenceKind,
  evidenceObjectKey,
  isInstitutionEvidence,
  looksLikePdf,
  MAX_EVIDENCE_BYTES,
  MAX_EVIDENCE_MB,
  pendingEvidenceKey,
} from '@/lib/evidence'
import { deleteObject, objectSize, presignDownload, presignUpload, putObject, readObject } from '@/lib/storage'
import { validated } from '@/lib/validate'
import { evidenceConfirmSchema, evidenceUploadSchema } from '@/lib/validation/evidence'

// Evidence upload (PRD §8): the browser asks for a 5-minute upload URL, sends the PDF straight to storage,
// then asks the server to check the stored file and record it. Keys are built from ids, never file names.

const pageFor = (kind: EvidenceKind) => (isInstitutionEvidence(kind) ? 'institutions' : 'programs')

async function ownerIsLive(tx: Tx | typeof db, kind: EvidenceKind, ownerId: string): Promise<boolean> {
  const rows = isInstitutionEvidence(kind)
    ? await tx
        .select({ id: institution.id })
        .from(institution)
        .where(and(eq(institution.id, ownerId), isNull(institution.deletedAt)))
    : await tx
        .select({ id: program.id })
        .from(program)
        .innerJoin(institution, eq(institution.id, program.institutionId))
        .where(and(eq(program.id, ownerId), isNull(program.deletedAt), isNull(institution.deletedAt)))
  return rows.length > 0
}

const removed = () => refuse('This record has been removed.')

export const requestEvidenceUpload = createServerFn({ method: 'POST' })
  .validator(validated(evidenceUploadSchema))
  .handler(async ({ data }): Promise<ActionResult<{ fileId: string; url: string }>> => {
    await requirePage(pageFor(data.kind), 'edit')
    if (!(await ownerIsLive(db, data.kind, data.ownerId))) return removed()
    const fileId = randomUUID()
    const url = await presignUpload(pendingEvidenceKey(fileId), 'application/pdf', data.sizeBytes)
    return { ok: true, fileId, url }
  })

export const confirmEvidenceUpload = createServerFn({ method: 'POST' })
  .validator(validated(evidenceConfirmSchema))
  .handler(async ({ data }): Promise<ActionResult> => {
    const actor = await requirePage(pageFor(data.kind), 'edit')
    const pendingKey = pendingEvidenceKey(data.fileId)
    const key = evidenceObjectKey(data.kind, data.ownerId, data.fileId)
    const already = await db.select({ id: evidenceFile.id }).from(evidenceFile).where(eq(evidenceFile.id, data.fileId))
    if (already.length > 0) return { ok: true }

    const size = await objectSize(pendingKey)
    if (size === null) return refuse('The upload did not finish. Try again.')
    // Never trust the browser: check the stored bytes themselves.
    const bytes = size > 0 && size <= MAX_EVIDENCE_BYTES ? await readObject(pendingKey) : null
    const problem = !bytes
      ? `This file is empty or larger than ${MAX_EVIDENCE_MB} MB.`
      : !looksLikePdf(bytes)
        ? 'This file is not a real PDF. Choose a PDF file.'
        : null
    if (problem || !bytes) {
      await deleteObject(pendingKey)
      return refuse(problem ?? 'Choose a PDF file.')
    }

    const sha256 = createHash('sha256').update(bytes).digest('hex')
    const forInstitution = isInstitutionEvidence(data.kind)
    const ownerColumn = forInstitution ? evidenceFile.institutionId : evidenceFile.programId
    try {
      const result = await db.transaction(async (tx) => {
        if (!(await ownerIsLive(tx, data.kind, data.ownerId))) return removed()
        // The replaced file stays in storage and in the table, marked as no longer current.
        const [previous] = await tx
          .update(evidenceFile)
          .set({ isCurrent: false })
          .where(and(eq(ownerColumn, data.ownerId), eq(evidenceFile.kind, data.kind), eq(evidenceFile.isCurrent, true)))
          .returning({ fileName: evidenceFile.fileName })
        // Inserting the row claims the file id: a second confirm of the same upload fails here, before writing.
        await tx.insert(evidenceFile).values({
          id: data.fileId,
          institutionId: forInstitution ? data.ownerId : null,
          programId: forInstitution ? null : data.ownerId,
          kind: data.kind,
          objectKey: key,
          fileName: data.fileName,
          mimeType: 'application/pdf',
          sizeBytes: size,
          sha256,
          uploadedBy: actor.id,
        })
        await writeAudit(tx, {
          entityType: forInstitution ? 'institution' : 'program',
          entityId: data.ownerId,
          action: 'update',
          changes: { [data.kind]: { from: previous?.fileName ?? null, to: data.fileName } },
          actorId: actor.id,
        })
        // Store the checked bytes under a key no browser can write to. The pending copy can still be
        // overwritten until its upload URL expires, so it is never the one recorded.
        await putObject(key, bytes, 'application/pdf')
        return { ok: true } as const
      })
      if (result.ok) await deleteObject(pendingKey)
      return result
    } catch (error) {
      if (uniqueViolation(error) === 'evidence_files_pkey') return { ok: true } // already recorded by a parallel call
      throw error
    }
  })

/** A 5-minute link to view or download a file, for anyone who can view the record the file belongs to. */
export const getEvidenceDownload = createServerFn({ method: 'POST' })
  .validator(validated(z.object({ fileId: z.uuid(), mode: z.enum(['view', 'download']).default('download') })))
  .handler(async ({ data }): Promise<ActionResult<{ url: string }>> => {
    if (!(await loadCurrentUser())) throw new AccessError('Your session has ended. Sign in again.')
    const [file] = await db
      .select({
        objectKey: evidenceFile.objectKey,
        fileName: evidenceFile.fileName,
        kind: evidenceFile.kind,
        institutionId: evidenceFile.institutionId,
        programId: evidenceFile.programId,
      })
      .from(evidenceFile)
      .where(eq(evidenceFile.id, data.fileId))
    if (!file) return refuse('This file could not be found.')
    await requirePage(pageFor(file.kind), 'view')
    const ownerId = file.institutionId ?? file.programId
    if (!ownerId || !(await ownerIsLive(db, file.kind, ownerId))) return refuse('This file could not be found.')
    return { ok: true, url: await presignDownload(file.objectKey, file.fileName, data.mode) }
  })
