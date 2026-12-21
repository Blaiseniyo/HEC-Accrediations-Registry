import { sql } from 'drizzle-orm'
import {
  boolean,
  char,
  check,
  date,
  index,
  integer,
  jsonb,
  smallint,
  snakeCase,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'
import { MAX_EVIDENCE_BYTES } from '@/lib/evidence'
import { institutionNextReviewSql, programNextReviewSql } from '@/lib/review'
import { user } from './auth'
import {
  approvalStatus,
  commentSource,
  evidenceKind,
  evidenceVerdict,
  importMode,
  importStatus,
  ownership,
} from './enums'

// The accreditation registry (PRD §4). Dates are `date` (ISO strings in TypeScript).

const isoDate = () => date({ mode: 'string' })

const timestamps = {
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
}

/** Official records: who changed them, and soft delete (nothing official is hard-deleted). */
const recordKeeping = {
  ...timestamps,
  createdBy: uuid().references(() => user.id, { onDelete: 'set null' }),
  updatedBy: uuid().references(() => user.id, { onDelete: 'set null' }),
  deletedAt: timestamp({ withTimezone: true }),
}

export const qualificationLevel = snakeCase.table(
  'qualification_levels',
  {
    level: smallint().primaryKey(),
    name: text().notNull(),
    defaultDurationYears: smallint().notNull(),
    ...timestamps,
  },
  (t) => [
    check('qualification_levels_level_range', sql`${t.level} between 6 and 10`),
    check('qualification_levels_duration_range', sql`${t.defaultDurationYears} between 1 and 10`),
  ],
)

export const importBatch = snakeCase.table('import_batches', {
  id: uuid().primaryKey().defaultRandom(),
  fileName: text().notNull(),
  objectKey: text().notNull(),
  mode: importMode().notNull(),
  status: importStatus().notNull(),
  summary: jsonb().notNull().default({}),
  createdBy: uuid().references(() => user.id, { onDelete: 'set null' }),
  ...timestamps,
})

export const institution = snakeCase.table(
  'institutions',
  {
    id: uuid().primaryKey().defaultRandom(),
    name: text().notNull(),
    acronym: varchar({ length: 20 }),
    ownership: ownership().notNull(),
    mainCampus: text(),
    accreditationDate: isoDate().notNull(),
    lastReviewDate: isoDate(),
    nextReviewDate: isoDate().generatedAlwaysAs(institutionNextReviewSql),
    accreditationEvidence: evidenceVerdict(),
    lastReviewEvidence: evidenceVerdict(),
    importBatchId: uuid().references(() => importBatch.id, { onDelete: 'set null' }),
    ...recordKeeping,
  },
  (t) => [
    check('institutions_name_length', sql`char_length(${t.name}) between 3 and 200`),
    check('institutions_acronym_format', sql`${t.acronym} ~ '^[A-Z0-9&-]+$'`),
    check('institutions_main_campus_length', sql`char_length(${t.mainCampus}) <= 120`),
    check('institutions_review_after_accreditation', sql`${t.lastReviewDate} >= ${t.accreditationDate}`),
    uniqueIndex('institutions_name_unique').on(sql`lower(${t.name})`).where(sql`${t.deletedAt} is null`),
    uniqueIndex('institutions_acronym_unique')
      .on(t.acronym)
      .where(sql`${t.acronym} is not null and ${t.deletedAt} is null`),
    index('institutions_next_review_date_index').on(t.nextReviewDate),
    index('institutions_ownership_index').on(t.ownership),
    index('institutions_name_trgm_index').using('gin', sql`${t.name} gin_trgm_ops`),
  ],
)

export const program = snakeCase.table(
  'programs',
  {
    id: uuid().primaryKey().defaultRandom(),
    institutionId: uuid()
      .notNull()
      .references(() => institution.id, { onDelete: 'restrict' }),
    name: text().notNull(),
    level: smallint()
      .notNull()
      .references(() => qualificationLevel.level),
    durationYears: smallint().notNull(),
    /** Required in the form; nullable so imported rows without a date can be stored and flagged. */
    firstAccreditationDate: isoDate(),
    lastRevisionApprovalDate: isoDate(),
    nextReviewDate: isoDate().generatedAlwaysAs(programNextReviewSql),
    approvalStatus: approvalStatus().notNull().default('approved'),
    /** "Revision submitted / scheduled"; null when not recorded. */
    revisionSubmitted: boolean(),
    evidence1Correct: evidenceVerdict('evidence_1_correct'),
    evidence2Correct: evidenceVerdict('evidence_2_correct'),
    evidenceIssueDetail: text(),
    importBatchId: uuid().references(() => importBatch.id, { onDelete: 'set null' }),
    ...recordKeeping,
  },
  (t) => [
    check('programs_name_length', sql`char_length(${t.name}) between 3 and 300`),
    check('programs_duration_range', sql`${t.durationYears} between 1 and 10`),
    check('programs_revision_after_accreditation', sql`${t.lastRevisionApprovalDate} >= ${t.firstAccreditationDate}`),
    check('programs_issue_detail_length', sql`char_length(${t.evidenceIssueDetail}) <= 1000`),
    uniqueIndex('programs_name_level_unique')
      .on(t.institutionId, sql`lower(${t.name})`, t.level)
      .where(sql`${t.deletedAt} is null`),
    index('programs_institution_id_index').on(t.institutionId),
    index('programs_next_review_date_index').on(t.nextReviewDate),
    index('programs_level_index').on(t.level),
    index('programs_approval_status_index').on(t.approvalStatus),
    index('programs_name_trgm_index').using('gin', sql`${t.name} gin_trgm_ops`),
  ],
)

export const evidenceFile = snakeCase.table(
  'evidence_files',
  {
    id: uuid().primaryKey().defaultRandom(),
    institutionId: uuid().references(() => institution.id, { onDelete: 'restrict' }),
    programId: uuid().references(() => program.id, { onDelete: 'restrict' }),
    kind: evidenceKind().notNull(),
    objectKey: text().notNull().unique(),
    fileName: text().notNull(),
    mimeType: text().notNull(),
    sizeBytes: integer().notNull(),
    sha256: char({ length: 64 }).notNull(),
    /** Replaced files are kept with false, for the history. */
    isCurrent: boolean().notNull().default(true),
    uploadedBy: uuid().references(() => user.id, { onDelete: 'set null' }),
    uploadedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    ...timestamps,
  },
  (t) => [
    check('evidence_files_one_owner', sql`num_nonnulls(${t.institutionId}, ${t.programId}) = 1`),
    check(
      'evidence_files_kind_matches_owner',
      sql`(${t.kind} in ('institution_accreditation', 'institution_last_review')) = (${t.institutionId} is not null)`,
    ),
    check('evidence_files_pdf_only', sql`${t.mimeType} = 'application/pdf'`),
    check('evidence_files_size', sql`${t.sizeBytes} > 0 and ${t.sizeBytes} <= ${sql.raw(String(MAX_EVIDENCE_BYTES))}`),
    check('evidence_files_file_name_length', sql`char_length(${t.fileName}) between 1 and 255`),
    uniqueIndex('evidence_files_program_current_unique').on(t.programId, t.kind).where(sql`${t.isCurrent}`),
    uniqueIndex('evidence_files_institution_current_unique').on(t.institutionId, t.kind).where(sql`${t.isCurrent}`),
  ],
)

export const programComment = snakeCase.table(
  'program_comments',
  {
    id: uuid().primaryKey().defaultRandom(),
    programId: uuid()
      .notNull()
      .references(() => program.id, { onDelete: 'cascade' }),
    /** Null for comments imported from Excel. */
    authorId: uuid().references(() => user.id, { onDelete: 'set null' }),
    source: commentSource().notNull(),
    body: text().notNull(),
    deletedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    check('program_comments_body_length', sql`char_length(btrim(${t.body})) between 1 and 2000`),
    index('program_comments_program_created_index').on(t.programId, t.createdAt.desc()),
  ],
)
