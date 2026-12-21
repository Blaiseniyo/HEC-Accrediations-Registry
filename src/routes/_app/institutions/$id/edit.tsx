import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { HistoryCard } from '@/components/history-card'
import { InstitutionForm, institutionFieldLabels } from '@/components/institutions/institution-form'
import { institutionHistoryQuery, institutionQuery } from '@/components/institutions/institutions-query'
import { RemoveInstitution } from '@/components/institutions/remove-institution'
import { Breadcrumb } from '@/components/layout/breadcrumb'
import { Page } from '@/components/layout/page'
import { PageHeader } from '@/components/layout/page-header'
import { PageError, PageNotFound } from '@/components/page-states'
import { Skeleton } from '@/components/ui/skeleton'
import { evidenceFileLabels } from '@/lib/evidence'
import { requireEdit } from '@/lib/route-access'
import { isUuid } from '@/lib/validation/registry'

export const Route = createFileRoute('/_app/institutions/$id/edit')({
  beforeLoad: ({ context }) => requireEdit(context.user, 'institutions'),
  loader: async ({ context, params }) => {
    if (!isUuid(params.id)) throw notFound()
    const [institution] = await Promise.all([
      context.queryClient.ensureQueryData(institutionQuery(params.id)),
      context.queryClient.ensureQueryData(institutionHistoryQuery(params.id)),
    ])
    if (!institution) throw notFound()
  },
  head: () => ({ meta: [{ title: 'Edit institution · Accreditation Registry' }] }),
  pendingComponent: () => (
    <Page width="form">
      <Skeleton className="h-5 w-48" />
      <Skeleton className="h-[260px] rounded-xl" />
      <Skeleton className="h-[220px] rounded-xl" />
    </Page>
  ),
  notFoundComponent: () => <PageNotFound what="institution" />,
  errorComponent: () => (
    <Page width="form">
      <PageError title="Edit institution" />
    </Page>
  ),
  component: EditInstitutionPage,
})

function EditInstitutionPage() {
  const { id } = Route.useParams()
  const { data } = useSuspenseQuery(institutionQuery(id))
  const { data: history } = useSuspenseQuery(institutionHistoryQuery(id))
  if (!data) return <PageNotFound what="institution" />

  return (
    <Page width="form">
      <Breadcrumb institution={{ id, label: data.acronym ?? data.name }} current="Edit" />
      <PageHeader
        title="Edit institution"
        subtitle="Changes are saved to the record and logged with your name and the date."
      />
      <InstitutionForm
        key={data.id}
        existing={data}
        footerStart={<RemoveInstitution id={id} name={data.acronym ?? data.name} programCount={data.programCount} />}
      >
        <HistoryCard entries={history} labels={{ ...institutionFieldLabels, ...evidenceFileLabels }} />
      </InstitutionForm>
    </Page>
  )
}
