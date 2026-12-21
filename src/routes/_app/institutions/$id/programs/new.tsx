import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { Breadcrumb } from '@/components/layout/breadcrumb'
import { Page } from '@/components/layout/page'
import { PageHeader } from '@/components/layout/page-header'
import { PageError, PageNotFound } from '@/components/page-states'
import { ProgramForm } from '@/components/programs/program-form'
import { programFormOptionsQuery } from '@/components/programs/programs-query'
import { Skeleton } from '@/components/ui/skeleton'
import { requireEdit } from '@/lib/route-access'
import { isUuid } from '@/lib/validation/registry'

export const Route = createFileRoute('/_app/institutions/$id/programs/new')({
  beforeLoad: ({ context }) => requireEdit(context.user, 'programs'),
  loader: async ({ context, params }) => {
    if (!isUuid(params.id)) throw notFound()
    const options = await context.queryClient.ensureQueryData(programFormOptionsQuery)
    if (!options.institutions.some((i) => i.id === params.id)) throw notFound()
  },
  head: () => ({ meta: [{ title: 'Add program · Accreditation Registry' }] }),
  pendingComponent: () => (
    <Page width="form">
      <Skeleton className="h-5 w-48" />
      <Skeleton className="h-[260px] rounded-xl" />
    </Page>
  ),
  notFoundComponent: () => <PageNotFound what="institution" />,
  errorComponent: () => (
    <Page width="form">
      <PageError title="Add program" />
    </Page>
  ),
  component: AddProgramPage,
})

function AddProgramPage() {
  const { id } = Route.useParams()
  const { data: options } = useSuspenseQuery(programFormOptionsQuery)
  const institution = options.institutions.find((i) => i.id === id)

  return (
    <Page width="form">
      <Breadcrumb
        institution={institution && { id, label: institution.acronym ?? institution.name }}
        current="Add program"
      />
      <PageHeader title="Add program" subtitle="Fields follow the HEC accreditation spreadsheet." />
      <ProgramForm options={options} institutionId={id} />
    </Page>
  )
}
