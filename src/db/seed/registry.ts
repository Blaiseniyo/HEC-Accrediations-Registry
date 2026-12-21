import { createHash, randomUUID } from 'node:crypto'
import { subDays, subYears } from 'date-fns'
import { sql } from 'drizzle-orm'
import { db, type Tx } from '@/db'
import { evidenceFile, institution, program, programComment } from '@/db/schema'
import { type IsoDate, toIsoDate } from '@/lib/dates'
import { type EvidenceKind, type EvidenceVerdict, evidenceObjectKey } from '@/lib/evidence'
import { PROGRAM_REVIEW_EXTRA_YEARS } from '@/lib/review'
import { putObject } from '@/lib/storage'
import { type Level, levels } from './levels'

// Development sample data (PRD §8): AUCA as shown in the approved design, plus five clearly
// fake institutions. Dates of the fake programs are set relative to today so every review
// status always appears, whenever the seed runs.

type ProgramSeed = {
  name: string
  level: Level
  durationYears: number
  firstAccreditationDate: IsoDate | null
  lastRevisionApprovalDate: IsoDate | null
  approvalStatus?: 'approved' | 'not_approved'
  revisionSubmitted?: boolean | null
  evidence1Correct: EvidenceVerdict | null
  evidence2Correct: EvidenceVerdict | null
  evidenceIssueDetail?: string
  /** The Excel "Any comment?" value, stored as an imported comment. */
  importedComment?: string
  userComment?: string
  files?: { kind: EvidenceKind; fileName: string }[]
}

type InstitutionSeed = {
  name: string
  acronym: string
  ownership: 'public' | 'private'
  mainCampus: string
  accreditationDate: IsoDate
  lastReviewDate: IsoDate | null
  accreditationEvidence: EvidenceVerdict | null
  lastReviewEvidence: EvidenceVerdict | null
  programs: ProgramSeed[]
}

/** Marks the placeholder institutions, as in the design ("AIT · Public · sample"). */
export const SAMPLE_CAMPUS = 'sample'

const NOT_APPROVED = 'NOT APPROVED: Programs not approved'

function auca(): InstitutionSeed {
  const bachelor = (
    name: string,
    first: IsoDate | null,
    revised: IsoDate | null,
    extra: Partial<ProgramSeed> = {},
  ): ProgramSeed => ({
    name,
    level: 8,
    durationYears: 4,
    firstAccreditationDate: first,
    lastRevisionApprovalDate: revised,
    evidence1Correct: 'yes',
    evidence2Correct: 'yes',
    ...extra,
  })
  const master = (name: string, first: IsoDate, extra: Partial<ProgramSeed> = {}): ProgramSeed => ({
    name,
    level: 9,
    durationYears: 2,
    firstAccreditationDate: first,
    lastRevisionApprovalDate: null,
    evidence1Correct: 'yes',
    evidence2Correct: 'yes',
    ...extra,
  })
  const notApproved = { approvalStatus: 'not_approved', evidence2Correct: 'no', importedComment: NOT_APPROVED } as const

  return {
    name: 'Adventist University of Central Africa',
    acronym: 'AUCA',
    ownership: 'private',
    mainCampus: 'Kigali',
    accreditationDate: '1980-11-19',
    lastReviewDate: null,
    accreditationEvidence: 'not_provided',
    lastReviewEvidence: 'not_provided',
    programs: [
      bachelor('Bachelor of Business Administration with Honors in Marketing', '2012-12-13', null, {
        importedComment: 'Marketing department not yet revised',
      }),
      bachelor('Bachelor of Business Administration with Honors in Finance', '2012-12-13', '2026-01-26'),
      bachelor(
        'Bachelor of Business Administration with Honors in Accounting',
        '2012-12-13',
        '2026-01-26',
        notApproved,
      ),
      bachelor(
        'Bachelor of Business Administration with Honors in Management',
        '2012-12-13',
        '2026-01-26',
        notApproved,
      ),
      bachelor('Bachelor of Science with Honours in Information Management', '2012-12-13', '2026-01-26', notApproved),
      bachelor('Bachelor of Science with Honours in Software Engineering', '2012-12-13', '2026-01-26'),
      bachelor('Bachelor of Science with Honours in Nursing', '2015-03-26', '2025-02-09'),
      bachelor('Bachelor of Science with Honours in Midwifery', '2015-03-26', '2025-02-09'),
      bachelor('Medical Degree program (Bachelor of Medicine & Surgery)', '2020-10-26', null, {
        durationYears: 6,
        revisionSubmitted: true,
        importedComment: 'The revision of Medical school is still ongoing.',
        files: [
          { kind: 'program_evidence_1', fileName: 'Accreditation_2020.pdf' },
          { kind: 'program_evidence_2', fileName: 'Program_approval_2020.pdf' },
        ],
      }),
      bachelor('Bachelor of Education in English and French Literature', '2012-12-13', '2025-02-22'),
      bachelor('Bachelor of Education in Educational Psychology and Religion', '2012-12-13', '2025-02-22', {
        evidence2Correct: 'no',
        importedComment: 'Not mentioned in the approval document',
      }),
      bachelor('Bachelor of Education in Geography and History', '2012-12-13', '2025-02-22'),
      bachelor('Bachelor of Education in Mathematics and Economics', '2012-12-13', '2025-02-22'),
      bachelor('Bachelor of Science with Honors in Network & Communication Systems', '2012-12-13', '2026-01-26'),
      bachelor('Bachelor of Education in Accounting and Information Technology', null, null, {
        evidence1Correct: 'not_provided',
        evidence2Correct: 'not_provided',
        importedComment:
          'NOT PROVIDED: listed in the HEC 2025 list of accredited programs; no submission or evidence provided by the institution',
      }),
      master(
        'Master of Business Administration with 4 options: Accounting, Finance, Management, Human Resource Management',
        '2014-10-09',
        {
          evidence2Correct: 'no',
          importedComment: 'MBA in Project Management is credited in 03/04/2023 with Big Data',
        },
      ),
      master(
        'Master of Arts in Education, with 2 options: a) Educational Administration and Curriculum, b) Teaching and Supervision',
        '2014-10-09',
      ),
      master('Master of Science in Big Data Analytics', '2023-03-04', {
        importedComment: 'The last revision of all Masters programs is still ongoing',
      }),
    ],
  }
}

type SampleSpec = Omit<InstitutionSeed, 'programs' | 'mainCampus'> & { overdue: number; fields: string[] }

/** The five placeholder institutions from the design, with their program counts and overdue counts. */
const samples: SampleSpec[] = [
  {
    name: 'Akagera Institute of Technology',
    acronym: 'AIT',
    ownership: 'public',
    accreditationDate: '2004-06-14',
    lastReviewDate: '2021-05-10',
    accreditationEvidence: 'yes',
    lastReviewEvidence: 'yes',
    overdue: 5,
    fields: [
      'Civil Engineering',
      'Electrical Engineering',
      'Mechanical Engineering',
      'Computer Engineering',
      'Information Technology',
      'Renewable Energy',
      'Mining Engineering',
      'Water and Environmental Engineering',
      'Construction Technology',
      'Automobile Technology',
      'Telecommunications',
      'Land Surveying',
      'Architecture',
      'Software Development',
      'Electronics',
      'Industrial Chemistry',
      'Food Processing',
      'Biomedical Equipment',
      'Geomatics',
      'Quantity Surveying',
      'Networking',
      'Cyber Security',
    ],
  },
  {
    name: 'Huye Polytechnic Institute',
    acronym: 'HPI',
    ownership: 'public',
    accreditationDate: '2006-11-11',
    lastReviewDate: '2019-03-04',
    accreditationEvidence: 'yes',
    lastReviewEvidence: 'no',
    overdue: 2,
    fields: [
      'Agriculture',
      'Animal Production',
      'Crop Production',
      'Veterinary Technology',
      'Forestry',
      'Agribusiness',
      'Irrigation and Drainage',
      'Horticulture',
      'Food Science',
      'Hospitality Management',
      'Tourism',
      'Culinary Arts',
      'Fashion Design',
      'Graphic Design',
      'Electrical Installation',
      'Plumbing',
      'Welding and Fabrication',
      'Carpentry',
    ],
  },
  {
    name: 'Kigali Metropolitan Business School',
    acronym: 'KMBS',
    ownership: 'private',
    accreditationDate: '2015-07-08',
    lastReviewDate: null,
    accreditationEvidence: 'yes',
    lastReviewEvidence: 'not_provided',
    overdue: 1,
    fields: [
      'Accounting',
      'Finance',
      'Marketing',
      'Human Resource Management',
      'Procurement',
      'Banking',
      'Insurance',
      'Entrepreneurship',
      'Logistics',
      'Economics',
      'Business Information Systems',
      'Taxation',
    ],
  },
  {
    name: 'Kivu Lakeside University',
    acronym: 'KLU',
    ownership: 'private',
    accreditationDate: '2009-09-21',
    lastReviewDate: '2018-06-18',
    accreditationEvidence: 'no',
    lastReviewEvidence: 'yes',
    overdue: 6,
    fields: [
      'Education',
      'Mathematics',
      'Physics',
      'Chemistry',
      'Biology',
      'English',
      'French',
      'Kinyarwanda',
      'History',
      'Geography',
      'Sociology',
      'Social Work',
      'Law',
      'Journalism',
    ],
  },
  {
    name: 'Virunga University of Health Sciences',
    acronym: 'VUHS',
    ownership: 'public',
    accreditationDate: '1998-03-02',
    lastReviewDate: '2022-10-03',
    accreditationEvidence: 'yes',
    lastReviewEvidence: 'yes',
    overdue: 3,
    fields: [
      'Nursing',
      'Midwifery',
      'Clinical Medicine',
      'Pharmacy',
      'Public Health',
      'Medical Laboratory Sciences',
      'Anaesthesia',
      'Physiotherapy',
      'Dental Therapy',
      'Radiography',
      'Nutrition',
      'Environmental Health',
      'Mental Health Nursing',
      'Ophthalmic Clinical Sciences',
      'Health Informatics',
      'Epidemiology',
    ],
  },
]

const titleByLevel: Record<Level, string> = {
  6: 'Advanced Diploma in',
  7: 'Ordinary Degree in',
  8: 'Bachelor of Science with Honours in',
  9: 'Master of Science in',
  10: 'PhD in',
}
const levelCycle: Level[] = [8, 8, 7, 8, 9, 6, 8, 8, 10, 8, 7, 9]
const verdictCycle: (EvidenceVerdict | null)[] = ['yes', 'yes', 'yes', 'no', 'yes', 'not_provided', 'yes', null]
const durationOf = (level: Level) => levels.find((l) => l.level === level)?.defaultDurationYears ?? 4

function samplePrograms(spec: SampleSpec, institutionIndex: number, today: Date): ProgramSeed[] {
  return spec.fields.map((field, i): ProgramSeed => {
    const level = levelCycle[(i + institutionIndex) % levelCycle.length] ?? 8
    const durationYears = durationOf(level)
    const cycle = durationYears + PROGRAM_REVIEW_EXTRA_YEARS
    const iso = (date: Date) => toIsoDate(date)
    const base = {
      name: `${titleByLevel[level]} ${field}`,
      level,
      durationYears,
      evidence1Correct: verdictCycle[i % verdictCycle.length] ?? 'yes',
      evidence2Correct: verdictCycle[(i + 3) % verdictCycle.length] ?? 'yes',
      revisionSubmitted: i % 3 === 0 ? true : i % 3 === 1 ? false : null,
    }
    const withIssueDetail = (p: ProgramSeed): ProgramSeed =>
      p.evidence1Correct === 'no' || p.evidence2Correct === 'no'
        ? { ...p, evidenceIssueDetail: 'The signed approval letter is missing from the file sent by the institution.' }
        : p

    // Status plan per institution: the design's overdue count first, then one of each other status.
    const slot = i - spec.overdue
    if (i < spec.overdue) {
      const basis = subDays(subYears(today, cycle), 30 * (i + 1))
      return withIssueDetail({ ...base, firstAccreditationDate: iso(basis), lastRevisionApprovalDate: null })
    }
    if (slot === 0) {
      const basis = subDays(subYears(today, cycle - 1), 60 + institutionIndex * 20) // review due in a few months
      return withIssueDetail({ ...base, firstAccreditationDate: iso(basis), lastRevisionApprovalDate: null })
    }
    if (slot === 1 && institutionIndex % 2 === 0) {
      return {
        ...base,
        firstAccreditationDate: null,
        lastRevisionApprovalDate: null,
        evidence1Correct: 'not_provided',
        evidence2Correct: 'not_provided',
        importedComment: 'Listed as accredited; no accreditation date provided by the institution.',
      }
    }
    const revised = subYears(today, (i % 2) + 1) // next review at least two years away
    const first = iso(subDays(subYears(revised, cycle), 10 * i))
    const notApproved = slot === 2 && institutionIndex % 2 === 1
    return withIssueDetail({
      ...base,
      firstAccreditationDate: first,
      lastRevisionApprovalDate: iso(revised),
      approvalStatus: notApproved ? 'not_approved' : 'approved',
      importedComment: notApproved ? 'NOT APPROVED: revision submitted without the required documents' : undefined,
      userComment: i % 4 === 3 ? 'Checked against the 2025 HEC list; dates confirmed with the institution.' : undefined,
    })
  })
}

/** Creates the six development institutions that do not exist yet. Returns how many were created. */
export async function seedRegistry(authorId: string, today = new Date()): Promise<number> {
  const all: InstitutionSeed[] = [
    auca(),
    ...samples.map(({ overdue, fields, ...spec }, index) => ({
      ...spec,
      mainCampus: SAMPLE_CAMPUS,
      programs: samplePrograms({ ...spec, overdue, fields }, index, today),
    })),
  ]

  let created = 0
  for (const seed of all) {
    const exists = await db
      .select({ id: institution.id })
      .from(institution)
      .where(sql`lower(${institution.name}) = lower(${seed.name}) and ${institution.deletedAt} is null`)
      .limit(1)
    if (exists.length > 0) continue
    await db.transaction((tx) => insertInstitution(tx, seed, authorId))
    created++
  }
  return created
}

async function insertInstitution(tx: Tx, seed: InstitutionSeed, authorId: string): Promise<void> {
  const { programs, ...fields } = seed
  const [inst] = await tx
    .insert(institution)
    .values({ ...fields, createdBy: authorId, updatedBy: authorId })
    .returning({ id: institution.id })
  if (!inst) throw new Error(`Could not create ${seed.name}`)

  for (const { importedComment, userComment, files, ...p } of programs) {
    const [row] = await tx
      .insert(program)
      .values({ ...p, institutionId: inst.id, createdBy: authorId, updatedBy: authorId })
      .returning({ id: program.id })
    if (!row) throw new Error(`Could not create ${p.name}`)

    if (importedComment)
      await tx.insert(programComment).values({ programId: row.id, source: 'import', body: importedComment })
    if (userComment) {
      await tx.insert(programComment).values({ programId: row.id, source: 'user', authorId, body: userComment })
    }
    for (const file of files ?? []) await uploadSamplePdf(tx, row.id, file.kind, file.fileName, authorId)
  }
}

async function uploadSamplePdf(tx: Tx, programId: string, kind: EvidenceKind, fileName: string, uploadedBy: string) {
  const fileId = randomUUID()
  const bytes = samplePdf(fileName)
  const objectKey = evidenceObjectKey(kind, programId, fileId)
  await putObject(objectKey, bytes, 'application/pdf')
  await tx.insert(evidenceFile).values({
    id: fileId,
    programId,
    kind,
    objectKey,
    fileName,
    mimeType: 'application/pdf',
    sizeBytes: bytes.byteLength,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    uploadedBy,
  })
}

/** A tiny valid one-page PDF saying it is sample data. */
function samplePdf(title: string): Uint8Array {
  const text = `Sample evidence file: ${title}. Development data only.`.replace(/[()\\]/g, '')
  const stream = `BT /F1 12 Tf 72 720 Td (${text}) Tj ET`
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let pdf = '%PDF-1.4\n'
  const offsets: number[] = []
  objects.forEach((body, i) => {
    offsets.push(pdf.length)
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`
  })
  const xref = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (const offset of offsets) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return new TextEncoder().encode(pdf)
}
