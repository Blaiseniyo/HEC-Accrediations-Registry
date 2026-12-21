CREATE TYPE "approval_status" AS ENUM('approved', 'not_approved');--> statement-breakpoint
CREATE TYPE "comment_source" AS ENUM('user', 'import');--> statement-breakpoint
CREATE TYPE "evidence_kind" AS ENUM('institution_accreditation', 'institution_last_review', 'program_evidence_1', 'program_evidence_2');--> statement-breakpoint
CREATE TYPE "evidence_verdict" AS ENUM('yes', 'no', 'not_provided');--> statement-breakpoint
CREATE TYPE "import_mode" AS ENUM('institutions_only', 'institutions_and_programs');--> statement-breakpoint
CREATE TYPE "import_status" AS ENUM('validated', 'committed', 'failed');--> statement-breakpoint
CREATE TYPE "ownership" AS ENUM('public', 'private');--> statement-breakpoint
CREATE TABLE "evidence_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"institution_id" uuid,
	"program_id" uuid,
	"kind" "evidence_kind" NOT NULL,
	"object_key" text NOT NULL UNIQUE,
	"file_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"sha256" char(64) NOT NULL,
	"is_current" boolean DEFAULT true NOT NULL,
	"uploaded_by" uuid,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "evidence_files_one_owner" CHECK (num_nonnulls("institution_id", "program_id") = 1),
	CONSTRAINT "evidence_files_kind_matches_owner" CHECK (("kind" in ('institution_accreditation', 'institution_last_review')) = ("institution_id" is not null)),
	CONSTRAINT "evidence_files_pdf_only" CHECK ("mime_type" = 'application/pdf'),
	CONSTRAINT "evidence_files_size" CHECK ("size_bytes" > 0 and "size_bytes" <= 20971520),
	CONSTRAINT "evidence_files_file_name_length" CHECK (char_length("file_name") between 1 and 255)
);
--> statement-breakpoint
CREATE TABLE "import_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"file_name" text NOT NULL,
	"object_key" text NOT NULL,
	"mode" "import_mode" NOT NULL,
	"status" "import_status" NOT NULL,
	"summary" jsonb DEFAULT '{}' NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "institutions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"name" text NOT NULL,
	"acronym" varchar(20),
	"ownership" "ownership" NOT NULL,
	"main_campus" text,
	"accreditation_date" date NOT NULL,
	"last_review_date" date,
	"next_review_date" date GENERATED ALWAYS AS ((coalesce(last_review_date, accreditation_date) + make_interval(years => 7))::date) STORED,
	"accreditation_evidence" "evidence_verdict",
	"last_review_evidence" "evidence_verdict",
	"import_batch_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "institutions_name_length" CHECK (char_length("name") between 3 and 200),
	CONSTRAINT "institutions_acronym_format" CHECK ("acronym" ~ '^[A-Z0-9&-]+$'),
	CONSTRAINT "institutions_main_campus_length" CHECK (char_length("main_campus") <= 120),
	CONSTRAINT "institutions_review_after_accreditation" CHECK ("last_review_date" >= "accreditation_date")
);
--> statement-breakpoint
CREATE TABLE "programs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"institution_id" uuid NOT NULL,
	"name" text NOT NULL,
	"level" smallint NOT NULL,
	"duration_years" smallint NOT NULL,
	"first_accreditation_date" date,
	"last_revision_approval_date" date,
	"next_review_date" date GENERATED ALWAYS AS ((coalesce(last_revision_approval_date, first_accreditation_date) + make_interval(years => duration_years + 2))::date) STORED,
	"approval_status" "approval_status" DEFAULT 'approved'::"approval_status" NOT NULL,
	"revision_submitted" boolean,
	"evidence_1_correct" "evidence_verdict",
	"evidence_2_correct" "evidence_verdict",
	"evidence_issue_detail" text,
	"import_batch_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "programs_name_length" CHECK (char_length("name") between 3 and 300),
	CONSTRAINT "programs_duration_range" CHECK ("duration_years" between 1 and 10),
	CONSTRAINT "programs_revision_after_accreditation" CHECK ("last_revision_approval_date" >= "first_accreditation_date"),
	CONSTRAINT "programs_issue_detail_length" CHECK (char_length("evidence_issue_detail") <= 1000)
);
--> statement-breakpoint
CREATE TABLE "program_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"program_id" uuid NOT NULL,
	"author_id" uuid,
	"source" "comment_source" NOT NULL,
	"body" text NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "program_comments_body_length" CHECK (char_length(btrim("body")) between 1 and 2000)
);
--> statement-breakpoint
CREATE TABLE "qualification_levels" (
	"level" smallint PRIMARY KEY,
	"name" text NOT NULL,
	"default_duration_years" smallint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "qualification_levels_level_range" CHECK ("level" between 6 and 10),
	CONSTRAINT "qualification_levels_duration_range" CHECK ("default_duration_years" between 1 and 10)
);
--> statement-breakpoint
DROP INDEX "audit_log_entity_type_entity_id_index";--> statement-breakpoint
CREATE INDEX "audit_log_entity_index" ON "audit_log" ("entity_type","entity_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "evidence_files_program_current_unique" ON "evidence_files" ("program_id","kind") WHERE "is_current";--> statement-breakpoint
CREATE UNIQUE INDEX "evidence_files_institution_current_unique" ON "evidence_files" ("institution_id","kind") WHERE "is_current";--> statement-breakpoint
CREATE UNIQUE INDEX "institutions_name_unique" ON "institutions" (lower("name")) WHERE "deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "institutions_acronym_unique" ON "institutions" ("acronym") WHERE "acronym" is not null and "deleted_at" is null;--> statement-breakpoint
CREATE INDEX "institutions_next_review_date_index" ON "institutions" ("next_review_date");--> statement-breakpoint
CREATE INDEX "institutions_ownership_index" ON "institutions" ("ownership");--> statement-breakpoint
CREATE INDEX "institutions_name_trgm_index" ON "institutions" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "programs_name_level_unique" ON "programs" ("institution_id",lower("name"),"level") WHERE "deleted_at" is null;--> statement-breakpoint
CREATE INDEX "programs_institution_id_index" ON "programs" ("institution_id");--> statement-breakpoint
CREATE INDEX "programs_next_review_date_index" ON "programs" ("next_review_date");--> statement-breakpoint
CREATE INDEX "programs_level_index" ON "programs" ("level");--> statement-breakpoint
CREATE INDEX "programs_approval_status_index" ON "programs" ("approval_status");--> statement-breakpoint
CREATE INDEX "programs_name_trgm_index" ON "programs" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "program_comments_program_created_index" ON "program_comments" ("program_id","created_at" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "evidence_files" ADD CONSTRAINT "evidence_files_institution_id_institutions_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "evidence_files" ADD CONSTRAINT "evidence_files_program_id_programs_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "evidence_files" ADD CONSTRAINT "evidence_files_uploaded_by_user_id_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_created_by_user_id_fkey" FOREIGN KEY ("created_by") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "institutions" ADD CONSTRAINT "institutions_import_batch_id_import_batches_id_fkey" FOREIGN KEY ("import_batch_id") REFERENCES "import_batches"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "institutions" ADD CONSTRAINT "institutions_created_by_user_id_fkey" FOREIGN KEY ("created_by") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "institutions" ADD CONSTRAINT "institutions_updated_by_user_id_fkey" FOREIGN KEY ("updated_by") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "programs" ADD CONSTRAINT "programs_institution_id_institutions_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "programs" ADD CONSTRAINT "programs_level_qualification_levels_level_fkey" FOREIGN KEY ("level") REFERENCES "qualification_levels"("level");--> statement-breakpoint
ALTER TABLE "programs" ADD CONSTRAINT "programs_import_batch_id_import_batches_id_fkey" FOREIGN KEY ("import_batch_id") REFERENCES "import_batches"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "programs" ADD CONSTRAINT "programs_created_by_user_id_fkey" FOREIGN KEY ("created_by") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "programs" ADD CONSTRAINT "programs_updated_by_user_id_fkey" FOREIGN KEY ("updated_by") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "program_comments" ADD CONSTRAINT "program_comments_program_id_programs_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "program_comments" ADD CONSTRAINT "program_comments_author_id_user_id_fkey" FOREIGN KEY ("author_id") REFERENCES "user"("id") ON DELETE SET NULL;