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
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { formatDate, todayIso } from '@/lib/dates'
import { evidenceFileLabels, evidenceLabels } from '@/lib/evidence'
import { dueStatus, INSTITUTION_REVIEW_YEARS, institutionNextReview } from '@/lib/review'
import { type InstitutionFormValues, institutionSchema } from '@/lib/validation/institutions'
import {
  createInstitution,
  type InstitutionDetail,
  type InstitutionResult,
  updateInstitution,
} from '@/server/institutions'
import { ownershipLabels } from './institutions-table'

export const institutionFieldLabels: Record<keyof InstitutionFormValues, string> = {
  name: 'Name of the institution',
  acronym: 'Acronym',
  ownership: 'Ownership',
  mainCampus: 'Main campus',
  accreditationDate: 'Date of institution accreditation',
  lastReviewDate: 'Last institutional review date',
  accreditationEvidence: `${evidenceLabels.institution_accreditation} evidence`,
  lastReviewEvidence: `${evidenceLabels.institution_last_review} evidence`,
}

type FormValues = Omit<InstitutionFormValues, 'ownership'> & { ownership: InstitutionFormValues['ownership'] | '' }
type Field = keyof FormValues

const fieldSchema = (name: Field) => institutionSchema.shape[name]

function initialValues(existing?: InstitutionDetail): FormValues {
  return {
    name: existing?.name ?? '',
    acronym: existing?.acronym ?? '',
    ownership: existing?.ownership ?? '',
    mainCampus: existing?.mainCampus ?? '',
    accreditationDate: existing?.accreditationDate ?? '',
    lastReviewDate: existing?.lastReviewDate ?? '',
    accreditationEvidence: existing?.accreditationEvidence ?? null,
    lastReviewEvidence: existing?.lastReviewEvidence ?? null,
  }
}

type Props = { existing?: InstitutionDetail; footerStart?: React.ReactNode; children?: React.ReactNode }

/** Add institution (2.3) and Edit institution (2.4). `children` go between the evidence and the buttons. */
export function InstitutionForm({ existing, footerStart, children }: Props) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [refusal, setRefusal] = useState<{ field?: string; message: string }>()
  const saved = useRef(false)
  const evidence = usePendingEvidence()

  const form = useForm({
    defaultValues: initialValues(existing),
    validators: { onSubmit: ({ value }) => formErrors(institutionSchema, value) },
    onSubmit: async ({ value }) => {
      setRefusal(undefined)
      // The raw values go to the server, which cleans and checks them with the same schema.
      const data = value as InstitutionFormValues
      let result: InstitutionResult<{ id?: string }>
      try {
        result = existing
          ? await updateInstitution({ data: { ...data, id: existing.id } })
          : await createInstitution({ data })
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
      await queryClient.invalidateQueries({ queryKey: ['institutions'] })
      saved.current = true
      toast.success(existing ? 'Changes saved' : 'Institution added')
      for (const message of failed) toast.error(`Saved, but a file was not uploaded. ${message}`)
      await navigate({ to: '/institutions/$id', params: { id } })
    },
  })

  const isDirty = useStore(form.store, (state) => state.isDirty)
  const [accreditationDate, lastReviewDate] = useStore(form.store, (s) => [
    s.values.accreditationDate,
    s.values.lastReviewDate,
  ])
  const nextReview = nextReviewText(accreditationDate, lastReviewDate)
  const errorsFor = (name: Field, errors: readonly unknown[]) =>
    refusal?.field === name ? [refusal.message, ...errors] : errors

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

      <FormCard title="Institution">
        <form.Field name="name" validators={{ onBlur: ({ value }) => fieldError(fieldSchema('name'), value) }}>
          {(field) => (
            <FormField
              id="name"
              label={institutionFieldLabels.name}
              required
              wide
              errors={errorsFor('name', field.state.meta.errors)}
            >
              <Input
                id="name"
                placeholder="e.g. University of …"
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
                onBlur={field.handleBlur}
                {...describedBy('name', errorsFor('name', field.state.meta.errors))}
              />
            </FormField>
          )}
        </form.Field>
        <form.Field name="acronym" validators={{ onBlur: ({ value }) => fieldError(fieldSchema('acronym'), value) }}>
          {(field) => (
            <FormField id="acronym" label="Acronym" errors={errorsFor('acronym', field.state.meta.errors)}>
              <Input
                id="acronym"
                placeholder="e.g. AUCA"
                maxLength={20}
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value.toUpperCase())}
                onBlur={field.handleBlur}
                {...describedBy('acronym', errorsFor('acronym', field.state.meta.errors))}
              />
            </FormField>
          )}
        </form.Field>
        <form.Field
          name="ownership"
          validators={{ onSubmit: ({ value }) => fieldError(fieldSchema('ownership'), value) }}
        >
          {(field) => (
            <FormField id="ownership" label="Ownership" required errors={field.state.meta.errors}>
              <Select
                value={field.state.value}
                onValueChange={(value) => field.handleChange(value as FormValues['ownership'])}
              >
                <SelectTrigger id="ownership" className="w-full" {...describedBy('ownership', field.state.meta.errors)}>
                  <SelectValue placeholder="Select" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="public">{ownershipLabels.public}</SelectItem>
                  <SelectItem value="private">{ownershipLabels.private}</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          )}
        </form.Field>
        <form.Field
          name="mainCampus"
          validators={{ onBlur: ({ value }) => fieldError(fieldSchema('mainCampus'), value) }}
        >
          {(field) => (
            <FormField id="mainCampus" label="Main campus" errors={field.state.meta.errors}>
              <Input
                id="mainCampus"
                placeholder="District or city"
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
                onBlur={field.handleBlur}
                {...describedBy('mainCampus', field.state.meta.errors)}
              />
            </FormField>
          )}
        </form.Field>
      </FormCard>

      <FormCard
        title="Accreditation and review"
        description="The next institutional review is calculated, never typed."
      >
        <form.Field
          name="accreditationDate"
          validators={{ onBlur: ({ value }) => fieldError(fieldSchema('accreditationDate'), value) }}
        >
          {(field) => (
            <FormField
              id="accreditationDate"
              label={institutionFieldLabels.accreditationDate}
              required
              errors={field.state.meta.errors}
            >
              <Input
                id="accreditationDate"
                type="date"
                max={todayIso()}
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
                onBlur={field.handleBlur}
                {...describedBy('accreditationDate', field.state.meta.errors)}
              />
            </FormField>
          )}
        </form.Field>
        <form.Field
          name="lastReviewDate"
          validators={{ onBlur: ({ value }) => fieldError(fieldSchema('lastReviewDate'), value) }}
        >
          {(field) => (
            <FormField
              id="lastReviewDate"
              label={institutionFieldLabels.lastReviewDate}
              hint="Leave empty if the institution has not been reviewed."
              errors={field.state.meta.errors}
            >
              <Input
                id="lastReviewDate"
                type="date"
                max={todayIso()}
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
                onBlur={field.handleBlur}
                {...describedBy('lastReviewDate', field.state.meta.errors, true)}
              />
            </FormField>
          )}
        </form.Field>
        <FormField id="nextReview" label="Next institutional review" wide>
          <CalculatedDate
            id="nextReview"
            value={nextReview}
            rule={`Last review date, or accreditation date if none, + ${INSTITUTION_REVIEW_YEARS} years`}
          />
        </FormField>
      </FormCard>

      <FormCard title="Evidence" description="Upload the files and record whether each one is correct.">
        <form.Field name="accreditationEvidence">
          {(field) => (
            <EvidenceBox label={evidenceLabels.institution_accreditation}>
              <EvidenceFileInput
                label={evidenceLabels.institution_accreditation}
                current={existing?.accreditationFile ?? null}
                pending={evidence.files.institution_accreditation ?? null}
                onChange={(file) => evidence.setFile('institution_accreditation', file)}
              />
              <VerdictChoice
                name="accreditationEvidence"
                label={evidenceLabels.institution_accreditation}
                value={field.state.value}
                onChange={field.handleChange}
              />
            </EvidenceBox>
          )}
        </form.Field>
        <form.Field name="lastReviewEvidence">
          {(field) => (
            <EvidenceBox label={evidenceLabels.institution_last_review}>
              <EvidenceFileInput
                label={evidenceLabels.institution_last_review}
                current={existing?.lastReviewFile ?? null}
                pending={evidence.files.institution_last_review ?? null}
                onChange={(file) => evidence.setFile('institution_last_review', file)}
              />
              <VerdictChoice
                name="lastReviewEvidence"
                label={evidenceLabels.institution_last_review}
                value={field.state.value}
                onChange={field.handleChange}
              />
            </EvidenceBox>
          )}
        </form.Field>
      </FormCard>

      {children}

      <div className="flex flex-wrap items-center justify-end gap-2.5">
        {footerStart && <div className="mr-auto">{footerStart}</div>}
        <Button asChild variant="outline">
          {existing ? (
            <Link to="/institutions/$id" params={{ id: existing.id }}>
              Cancel
            </Link>
          ) : (
            <Link to="/institutions">Cancel</Link>
          )}
        </Button>
        <form.Subscribe selector={(s) => s.isSubmitting}>
          {(submitting) => (
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Saving…' : existing ? 'Save changes' : 'Save institution'}
            </Button>
          )}
        </form.Subscribe>
      </div>
    </form>
  )
}

export function EvidenceBox({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-[10px] border bg-muted/60 p-4 sm:col-span-2">
      <div className="font-medium text-sm">{label}</div>
      {children}
    </div>
  )
}

/** The live next review: shown once a valid accreditation date is entered, with "· overdue" when past. */
function nextReviewText(accreditationDate: string, lastReviewDate: string): string {
  const iso = /^\d{4}-\d{2}-\d{2}$/
  if (!iso.test(accreditationDate)) return 'Fills in after you enter a date'
  const next = institutionNextReview({
    accreditationDate,
    lastReviewDate: iso.test(lastReviewDate) ? lastReviewDate : null,
  })
  return dueStatus(next, todayIso()) === 'overdue' ? `${formatDate(next)} · overdue` : formatDate(next)
}
