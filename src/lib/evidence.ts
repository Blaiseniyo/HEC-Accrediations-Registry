// Evidence slots and verdicts (PRD §5). Labels are the exact wording of the Excel headers and the design.

export const EVIDENCE_VERDICTS = ['yes', 'no', 'not_provided'] as const
export type EvidenceVerdict = (typeof EVIDENCE_VERDICTS)[number]

export const verdictLabels: Record<EvidenceVerdict, string> = {
  yes: 'Yes',
  no: 'No',
  not_provided: 'Not provided by institution',
}

/** Shorter wording for badges and table cells, as in the design. */
export const verdictShortLabels: Record<EvidenceVerdict, string> = {
  yes: 'Yes',
  no: 'No',
  not_provided: 'Not provided',
}

export const EVIDENCE_KINDS = [
  'institution_accreditation',
  'institution_last_review',
  'program_evidence_1',
  'program_evidence_2',
] as const
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number]

export const evidenceLabels: Record<EvidenceKind, string> = {
  institution_accreditation: 'Institution accreditation',
  institution_last_review: 'Last institutional review',
  program_evidence_1: 'Evidence 1 correct? (first accreditation file & date)',
  program_evidence_2: 'Evidence 2 correct? (program accreditation evidence)',
}

/** An evidence issue is a slot answered No or Not provided by institution. */
export function isEvidenceIssue(verdict: EvidenceVerdict | null): boolean {
  return verdict === 'no' || verdict === 'not_provided'
}

const keySegments: Record<EvidenceKind, string> = {
  institution_accreditation: 'institutions/{id}/accreditation',
  institution_last_review: 'institutions/{id}/last_review',
  program_evidence_1: 'programs/{id}/evidence_1',
  program_evidence_2: 'programs/{id}/evidence_2',
}

/**
 * Where the browser uploads a file before it is checked. The checked file is then copied to its final key,
 * which no browser ever gets an upload URL for, so it cannot be swapped after the check.
 */
export function pendingEvidenceKey(fileId: string): string {
  return `pending/${fileId}.pdf`
}

/** Storage key built from ids only, never from the uploaded file's name (PRD §8). */
export function evidenceObjectKey(kind: EvidenceKind, ownerId: string, fileId: string): string {
  return `${keySegments[kind].replace('{id}', ownerId)}/${fileId}.pdf`
}

/** Shorter names for the change history, where the slot name is followed by "file". */
export const evidenceFileLabels: Record<EvidenceKind, string> = {
  institution_accreditation: 'Institution accreditation file',
  institution_last_review: 'Last institutional review file',
  program_evidence_1: 'Evidence 1 file',
  program_evidence_2: 'Evidence 2 file',
}

export const MAX_EVIDENCE_MB = 20
export const MAX_EVIDENCE_BYTES = MAX_EVIDENCE_MB * 1024 * 1024

export function isInstitutionEvidence(kind: EvidenceKind): boolean {
  return kind === 'institution_accreditation' || kind === 'institution_last_review'
}

/** The check made before upload, in the browser and on the server. Returns the problem, or null. */
export function evidenceFileProblem(file: { name: string; size: number }): string | null {
  if (!file.name.toLowerCase().endsWith('.pdf')) return 'Choose a PDF file.'
  if (file.size === 0) return 'This file is empty.'
  if (file.size > MAX_EVIDENCE_BYTES) return `This file is larger than ${MAX_EVIDENCE_MB} MB.`
  return null
}

/** A real PDF starts with "%PDF-", whatever its name says. */
export function looksLikePdf(bytes: Uint8Array): boolean {
  return [0x25, 0x50, 0x44, 0x46, 0x2d].every((byte, i) => bytes[i] === byte)
}
