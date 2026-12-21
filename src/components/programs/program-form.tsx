import { useForm, useStore } from '@tanstack/react-form'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { EvidenceFileInput } from '@/components/evidence/evidence-file-input'
import { usePendingEvidence } from '@/components/evidence/upload'
import { CalculatedDate } from '@/components/form/calculated-date'
import { FormCard } from '@/components/form/form-card'
import { describedBy, FormField } from '@/components/form/form-field'
import { UnsavedChangesGuard } from '@/components/form/unsaved-changes'
import { VerdictChoice } from '@/components/form/verdict-choice'
import { fieldError, formErrors } from '@/components/form/zod-form'
import { EvidenceBox } from '@/components/institutions/institution-form'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { formatDate, todayIso } from '@/lib/dates'
import { evidenceFileLabels, evidenceLabels } from '@/lib/evidence'
import { PROGRAM_REVIEW_EXTRA_YEARS, programNextReview, programStatus, reviewStatusLabels } from '@/lib/review'
import { COMMENT_MAX_LENGTH, firstCommentSchema } from '@/lib/validation/comments'
import {
  type NewProgramFormValues,
  newProgramSchema,
  type ProgramFormValues,
  programSchema,
} from '@/lib/validation/programs'
import { createProgram, type ProgramDetail, type ProgramResult, updateProgram } from '@/server/programs'

type Options = {
  institutions: { id: string; name: string; acronym: string | null }[]
  levels: { level: number; name: string; defaultDurationYears: number }[]
}

export const programFieldLabels: Record<keyof ProgramFormValues, string> = {
  institutionId: 'Name of the institution',
  name: 'Name of accredited / approved academic program',
  level: 'Level',
  durationYears: 'Program duration (years)',
  firstAccreditationDate: 'First accreditation date of the program',
  lastRevisionApprovalDate: 'Last date of revision approval',
  approvalStatus: 'Approval status',
  revisionSubmitted: 'Revision submitted / scheduled',
  evidence1Correct: evidenceLabels.program_evidence_1,
  evidence2Correct: evidenceLabels.program_evidence_2,
  evidenceIssueDetail: 'Evidence issue detail',
}

type Field = keyof ProgramFormValues
const fieldSchema = (name: Field) => programSchema.shape[name]
const check = (name: Field) => ({ onBlur: ({ value }: { value: unknown }) => fieldError(fieldSchema(name), value) })
const checkOnSubmit = (name: Field) => ({
  onSubmit: ({ value }: { value: unknown }) => fieldError(fieldSchema(name), value),
})

function initialValues(institutionId: string, existing?: ProgramDetail): NewProgramFormValues {
  const submitted = existing?.revisionSubmitted
  return {
    institutionId: existing?.institution.id ?? institutionId,
    name: existing?.name ?? '',
    level: existing ? String(existing.level) : '',
    durationYears: existing ? String(existing.durationYears) : '',
    firstAccreditationDate: existing?.firstAccreditationDate ?? '',
    lastRevisionApprovalDate: existing?.lastRevisionApprovalDate ?? '',
    approvalStatus: existing?.approvalStatus ?? 'approved',
    revisionSubmitted: submitted === true ? 'yes' : submitted === false ? 'no' : '',
    evidence1Correct: existing?.evidence1Correct ?? null,
    evidence2Correct: existing?.evidence2Correct ?? null,
    evidenceIssueDetail: existing?.evidenceIssueDetail ?? '',
    comment: '',
  }
}

type Props = {
  options: Options
  /** Pre-selected institution when adding. */
  institutionId?: string
  existing?: ProgramDetail
  footerStart?: React.ReactNode
  /** Extra cards between the evidence and the buttons (comments, history). */
  children?: React.ReactNode
}

/** Add program (3.2) and Edit program (3.3). */
export function ProgramForm({ options, institutionId = '', existing, footerStart, children }: Props) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [refusal, setRefusal] = useState<{ field?: string; message: string }>()
  const saved = useRef(false)
  const evidence = usePendingEvidence()

  const form = useForm({
    defaultValues: initialValues(institutionId, existing),
    validators: { onSubmit: ({ value }) => formErrors(existing ? programSchema : newProgramSchema, value) },
    onSubmit: async ({ value }) => {
      setRefusal(undefined)
      let result: ProgramResult<{ id?: string }>
      try {
        result = existing
          ? await updateProgram({ data: { ...value, id: existing.id } })
          : await createProgram({ data: value })
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Something went wrong. Try again.')
        return
      }
      if (!result.ok) {
        setRefusal(result)
        if (!result.field) toast.error(result.message)
        return
      }
      const id = existing?.id ?? result.id
      if (!id) return
      const failed = await evidence.uploadAll(id, evidenceFileLabels)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['programs'] }),
        queryClient.invalidateQueries({ queryKey: ['institutions'] }),
      ])
      saved.current = true
      toast.success(existing ? 'Changes saved' : 'Program added')
      for (const message of failed) toast.error(`Saved, but a file was not uploaded. ${message}`)
      await navigate({ to: '/programs/$id', params: { id } })
    },
  })

  const isDirty = useStore(form.store, (s) => s.isDirty)
  const values = useStore(form.store, (s) => s.values)
  const errorsFor = (name: Field, errors: readonly unknown[]) =>
    refusal?.field === name ? [refusal.message, ...errors] : errors
  const cancelTo = existing
    ? { to: '/programs/$id' as const, params: { id: existing.id } }
    : institutionId
      ? { to: '/institutions/$id' as const, params: { id: institutionId } }
      : { to: '/institutions' as const }

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <UnsavedChangesGuard dirty={isDirty || evidence.hasFiles} saved={saved} />

      <FormCard title="Program">
        <form.Field name="institutionId" validators={checkOnSubmit('institutionId')}>
          {(field) => {
            const errors = errorsFor('institutionId', field.state.meta.errors)
            return (
              <FormField id="institutionId" label={programFieldLabels.institutionId} required wide errors={errors}>
                <Select value={field.state.value} onValueChange={field.handleChange}>
                  <SelectTrigger id="institutionId" className="w-full" {...describedBy('institutionId', errors)}>
                    <SelectValue placeholder="Select the institution" />
                  </SelectTrigger>
                  <SelectContent>
                    {options.institutions.map((i) => (
                      <SelectItem key={i.id} value={i.id}>
                        {i.acronym ? `${i.name} (${i.acronym})` : i.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
            )
          }}
        </form.Field>
        <form.Field name="name" validators={check('name')}>
          {(field) => {
            const errors = errorsFor('name', field.state.meta.errors)
            return (
              <FormField id="name" label={programFieldLabels.name} required wide errors={errors}>
                <Input
                  id="name"
                  placeholder="e.g. Bachelor of Science with Honours in …"
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur}
                  {...describedBy('name', errors)}
                />
              </FormField>
            )
          }}
        </form.Field>
        <form.Field
          name="level"
          validators={checkOnSubmit('level')}
          listeners={{
            // Fill the duration from the level's default while the duration is still empty.
            onChange: ({ value }) => {
              const level = options.levels.find((l) => String(l.level) === value)
              if (level && !form.getFieldValue('durationYears'))
                form.setFieldValue('durationYears', String(level.defaultDurationYears))
            },
          }}
        >
          {(field) => (
            <FormField id="level" label={programFieldLabels.level} required errors={field.state.meta.errors}>
              <Select value={field.state.value} onValueChange={field.handleChange}>
                <SelectTrigger id="level" className="w-full" {...describedBy('level', field.state.meta.errors)}>
                  <SelectValue placeholder="Select RQF level" />
                </SelectTrigger>
                <SelectContent>
                  {options.levels.map((l) => (
                    <SelectItem key={l.level} value={String(l.level)}>
                      Level {l.level} · {l.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          )}
        </form.Field>
        <form.Field name="durationYears" validators={check('durationYears')}>
          {(field) => (
            <FormField
              id="durationYears"
              label={programFieldLabels.durationYears}
              required
              hint="How many years the program takes to complete."
              errors={field.state.meta.errors}
            >
              <Input
                id="durationYears"
                type="number"
                inputMode="numeric"
                min={1}
                max={10}
                placeholder="e.g. 4"
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
                onBlur={field.handleBlur}
                {...describedBy('durationYears', field.state.meta.errors, true)}
              />
            </FormField>
          )}
        </form.Field>
      </FormCard>

      <FormCard title="Accreditation and review" description="The next review is calculated, never typed.">
        <form.Field name="firstAccreditationDate" validators={check('firstAccreditationDate')}>
          {(field) => (
            <FormField
              id="firstAccreditationDate"
              label={programFieldLabels.firstAccreditationDate}
              required
              errors={field.state.meta.errors}
            >
              <Input
                id="firstAccreditationDate"
                type="date"
                max={todayIso()}
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
                onBlur={field.handleBlur}
                {...describedBy('firstAccreditationDate', field.state.meta.errors)}
              />
            </FormField>
          )}
        </form.Field>
        <form.Field name="lastRevisionApprovalDate" validators={check('lastRevisionApprovalDate')}>
          {(field) => (
            <FormField
              id="lastRevisionApprovalDate"
              label={programFieldLabels.lastRevisionApprovalDate}
              hint="Leave empty if the program has never been revised."
              errors={field.state.meta.errors}
            >
              <Input
                id="lastRevisionApprovalDate"
                type="date"
                max={todayIso()}
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
                onBlur={field.handleBlur}
                {...describedBy('lastRevisionApprovalDate', field.state.meta.errors, true)}
              />
            </FormField>
          )}
        </form.Field>
        <FormField id="nextReview" label="Next review" wide>
          <CalculatedDate
            id="nextReview"
            value={nextReviewText(values)}
            rule={`Last revision approval (or first accreditation) + (duration + ${PROGRAM_REVIEW_EXTRA_YEARS}) years`}
          />
        </FormField>
        <form.Field name="revisionSubmitted">
          {(field) => (
            <FormField id="revisionSubmitted" label={programFieldLabels.revisionSubmitted}>
              <Select
                value={field.state.value || 'unknown'}
                onValueChange={(v) => field.handleChange(v === 'unknown' ? '' : (v as 'yes' | 'no'))}
              >
                <SelectTrigger id="revisionSubmitted" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="yes">Yes</SelectItem>
                  <SelectItem value="no">No</SelectItem>
                  <SelectItem value="unknown">Not recorded</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          )}
        </form.Field>
        <form.Field name="approvalStatus">
          {(field) => (
            <FormField id="approvalStatus" label={programFieldLabels.approvalStatus}>
              <Select
                value={field.state.value}
                onValueChange={(v) => field.handleChange(v as 'approved' | 'not_approved')}
              >
                <SelectTrigger id="approvalStatus" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="approved">Approved</SelectItem>
                  <SelectItem value="not_approved">Not approved</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          )}
        </form.Field>
      </FormCard>

      <FormCard title="Evidence" description="Upload the files and record whether each one is correct.">
        <form.Field name="evidence1Correct">
          {(field) => (
            <EvidenceBox label={evidenceLabels.program_evidence_1}>
              <EvidenceFileInput
                label={evidenceLabels.program_evidence_1}
                current={existing?.evidence1File ?? null}
                pending={evidence.files.program_evidence_1 ?? null}
                onChange={(file) => evidence.setFile('program_evidence_1', file)}
              />
              <VerdictChoice
                name="evidence1Correct"
                label={evidenceLabels.program_evidence_1}
                value={field.state.value}
                onChange={field.handleChange}
              />
            </EvidenceBox>
          )}
        </form.Field>
        <form.Field name="evidence2Correct">
          {(field) => (
            <EvidenceBox label={evidenceLabels.program_evidence_2}>
              <EvidenceFileInput
                label={evidenceLabels.program_evidence_2}
                current={existing?.evidence2File ?? null}
                pending={evidence.files.program_evidence_2 ?? null}
                onChange={(file) => evidence.setFile('program_evidence_2', file)}
              />
              <VerdictChoice
                name="evidence2Correct"
                label={evidenceLabels.program_evidence_2}
                value={field.state.value}
                onChange={field.handleChange}
              />
            </EvidenceBox>
          )}
        </form.Field>
        <form.Field name="evidenceIssueDetail" validators={check('evidenceIssueDetail')}>
          {(field) => (
            <FormField
              id="evidenceIssueDetail"
              label={programFieldLabels.evidenceIssueDetail}
              hint="What is wrong or missing, when an answer is No or Not provided."
              wide
              errors={field.state.meta.errors}
            >
              <Textarea
                id="evidenceIssueDetail"
                rows={3}
                maxLength={1000}
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
                onBlur={field.handleBlur}
                {...describedBy('evidenceIssueDetail', field.state.meta.errors, true)}
              />
            </FormField>
          )}
        </form.Field>
        {!existing && (
          <form.Field name="comment" validators={{ onBlur: ({ value }) => fieldError(firstCommentSchema, value) }}>
            {(field) => (
              <FormField
                id="comment"
                label="Any comment?"
                wide
                hint="Shown on the program page. More comments can be added any time after saving."
                errors={field.state.meta.errors}
              >
                <Textarea
                  id="comment"
                  rows={3}
                  maxLength={COMMENT_MAX_LENGTH}
                  placeholder="Notes for HEC staff"
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur}
                  {...describedBy('comment', field.state.meta.errors, true)}
                />
              </FormField>
            )}
          </form.Field>
        )}
      </FormCard>

      {children}

      <div className="flex flex-wrap items-center justify-end gap-2.5">
        {footerStart && <div className="mr-auto">{footerStart}</div>}
        <Button asChild variant="outline">
          <Link {...cancelTo}>Cancel</Link>
        </Button>
        <form.Subscribe selector={(s) => s.isSubmitting}>
          {(submitting) => (
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Saving…' : existing ? 'Save changes' : 'Save program'}
            </Button>
          )}
        </form.Subscribe>
      </div>
    </form>
  )
}

/** The live next review with its status, e.g. "2028-10-26 · not yet due". */
function nextReviewText(v: NewProgramFormValues): string {
  const iso = /^\d{4}-\d{2}-\d{2}$/
  const duration = Number(v.durationYears)
  if (!iso.test(v.firstAccreditationDate) || !Number.isInteger(duration) || duration < 1)
    return 'Fills in after you enter duration and a date'
  const dates = {
    firstAccreditationDate: v.firstAccreditationDate,
    lastRevisionApprovalDate: iso.test(v.lastRevisionApprovalDate) ? v.lastRevisionApprovalDate : null,
    durationYears: duration,
  }
  const status = programStatus({ ...dates, approvalStatus: v.approvalStatus }, todayIso())
  return `${formatDate(programNextReview(dates))} · ${reviewStatusLabels[status].toLowerCase()}`
}
