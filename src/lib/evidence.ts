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

/** Storage key built from ids only, never from the uploaded file's name (PRD §8). */
export function evidenceObjectKey(kind: EvidenceKind, ownerId: string, fileId: string): string {
  return `${keySegments[kind].replace('{id}', ownerId)}/${fileId}.pdf`
}
