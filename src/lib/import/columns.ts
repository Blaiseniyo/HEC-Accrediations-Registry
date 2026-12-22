// Spreadsheet columns and how they map to registry fields (PRD §4 "Excel column mapping"). Browser-safe.

export const INSTITUTION_FIELDS = [
  'institutionName',
  'acronym',
  'ownership',
  'mainCampus',
  'accreditationDate',
  'lastReviewDate',
] as const

export const PROGRAM_FIELDS = [
  'programName',
  'level',
  'durationYears',
  'firstAccreditationDate',
  'lastRevisionApprovalDate',
  'comment',
  'evidence1Correct',
  'evidence2Correct',
  'revisionSubmitted',
  'evidenceIssueDetail',
] as const

export const IMPORT_FIELDS = [...INSTITUTION_FIELDS, ...PROGRAM_FIELDS] as const
export type ImportField = (typeof IMPORT_FIELDS)[number]
export type ProgramField = (typeof PROGRAM_FIELDS)[number]

/** What a spreadsheet column is used for: a field, a value the system calculates, or nothing. */
export type ColumnUse = ImportField | 'calculated' | 'ignore'

export const importFieldLabels: Record<ImportField, string> = {
  institutionName: 'Name of the institution',
  acronym: 'Acronym',
  ownership: 'Ownership',
  mainCampus: 'Main campus',
  accreditationDate: 'Date of institution accreditation',
  lastReviewDate: 'Last institutional review date',
  programName: 'Program name',
  level: 'Level (RQF)',
  durationYears: 'Program duration (years)',
  firstAccreditationDate: 'First accreditation date',
  lastRevisionApprovalDate: 'Last date of revision approval',
  comment: 'Any comment?',
  evidence1Correct: 'Evidence 1 correct?',
  evidence2Correct: 'Evidence 2 correct?',
  revisionSubmitted: 'Revision submitted / scheduled',
  evidenceIssueDetail: 'Evidence issue detail',
}

/** Template headers: the HEC spreadsheet's own wording, so files made from them match automatically. */
export const TEMPLATE_HEADERS: Record<ImportField, string> = {
  institutionName: 'NAME OF THE INSTITUTION',
  acronym: 'Acronym',
  ownership: 'Ownership',
  mainCampus: 'Main campus',
  accreditationDate: 'Date of Institution accreditation',
  lastReviewDate: 'Last institutional review date',
  programName: 'Name Accredited/Approved academic programs',
  level: 'Levels',
  durationYears: 'Program duration (years)',
  firstAccreditationDate: 'First Accreditation date the program',
  lastRevisionApprovalDate: 'Last date of revision approval',
  comment: 'Any comment?',
  evidence1Correct: 'Evidence 1 correct? (first accreditation file & date)',
  evidence2Correct: 'Evidence 2 correct? (program accreditation evidence)',
  revisionSubmitted: 'Revision submitted / scheduled (per institution)',
  evidenceIssueDetail: 'Evidence issue detail (Column K / L)',
}

export const TEMPLATES = {
  institutions: [
    'NAME OF THE INSTITUTION',
    'Acronym',
    'Ownership',
    'Main campus',
    'Date of Institution accreditation',
    'Last institutional review date',
  ],
  programs: [
    'S/N',
    'NAME OF THE INSTITUTION',
    'Date of Institution accreditation',
    'Name Accredited/Approved academic programs',
    'Levels',
    'First Accreditation date the program',
    'Last date of revision approval',
    'Any comment?',
    'Evidence 1 correct? (first accreditation file & date)',
    'Evidence 2 correct? (program accreditation evidence)',
    'Revision submitted / scheduled (per institution)',
    'Evidence issue detail (Column K / L)',
  ],
} as const
export type TemplateKind = keyof typeof TEMPLATES

/** Other wordings seen for the same columns (the app's own form labels). */
const extraAliases: Partial<Record<ImportField, string[]>> = {
  programName: ['Program name', 'Name of accredited / approved academic program'],
  level: ['Level', 'Level (RQF)'],
  firstAccreditationDate: ['First accreditation date', 'First accreditation date of the program'],
  revisionSubmitted: ['Revision submitted / scheduled'],
  evidence1Correct: ['Evidence 1 correct?'],
  evidence2Correct: ['Evidence 2 correct?'],
  evidenceIssueDetail: ['Evidence issue detail'],
  institutionName: ['Name of the institution', 'Institution'],
  accreditationDate: ['Date of institution accreditation'],
}

const CALCULATED = ['Revision basis date', 'Next revision due', 'Revision status']

/** Case-, space- and slash-spacing-insensitive form of a header. */
export function normalizeHeader(header: string): string {
  return header
    .toLowerCase()
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s+/g, ' ')
    .trim()
}

const aliasToField = new Map<string, ColumnUse>()
for (const field of IMPORT_FIELDS) {
  for (const alias of [TEMPLATE_HEADERS[field], ...(extraAliases[field] ?? [])])
    aliasToField.set(normalizeHeader(alias), field)
}
for (const header of CALCULATED) aliasToField.set(normalizeHeader(header), 'calculated')

/** Suggests a use for each column. Each field is matched to one column at most (the first). */
export function matchColumns(headers: string[]): ColumnUse[] {
  const used = new Set<ColumnUse>()
  return headers.map((header) => {
    const use = aliasToField.get(normalizeHeader(header)) ?? 'ignore'
    if (use !== 'calculated' && use !== 'ignore') {
      if (used.has(use)) return 'ignore'
      used.add(use)
    }
    return use
  })
}
