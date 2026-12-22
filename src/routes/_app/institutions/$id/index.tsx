import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { InstitutionSummary } from '@/components/institutions/institution-summary'
import { institutionQuery } from '@/components/institutions/institutions-query'
import { ProgramsTable } from '@/components/institutions/programs-table'
import { Breadcrumb } from '@/components/layout/breadcrumb'
import { Page } from '@/components/layout/page'
import { PageError, PageNotFound } from '@/components/page-states'
import { Skeleton } from '@/components/ui/skeleton'
import { requireView } from '@/lib/route-access'
import { isUuid } from '@/lib/validation/registry'

export const Route = createFileRoute('/_app/institutions/$id/')({
  beforeLoad: ({ context }) => requireView(context.user, 'institutions'),
  loader: async ({ context, params }) => {
    if (!isUuid(params.id)) throw notFound()
    const institution = await context.queryClient.ensureQueryData(institutionQuery(params.id))
    if (!institution) throw notFound()
    return { title: institution.acronym ?? institution.name }
  },
  head: ({ loaderData }) => ({ meta: [{ title: `${loaderData?.title ?? 'Institution'} · Accreditation Registry` }] }),
  pendingComponent: InstitutionPending,
  notFoundComponent: () => <PageNotFound what="institution" />,
  errorComponent: () => (
    <Page width="wide">
      <PageError title="Institution" />
    </Page>
  ),
  component: InstitutionPage,
})

function InstitutionPage() {
  const { id } = Route.useParams()
  const { user } = Route.useRouteContext()
  const { data } = useSuspenseQuery(institutionQuery(id))
  if (!data) return <PageNotFound what="institution" />

  return (
    <Page width="wide">
      <Breadcrumb current={data.acronym ?? data.name} />
      <InstitutionSummary
        institution={data}
        canEdit={user.access.institutions.edit}
        canAddProgram={user.access.programs.edit}
      />
      {data.programs ? (
        <ProgramsTable programs={data.programs} canEdit={user.access.programs.edit} />
      ) : (
        <p className="m-0 rounded-xl border bg-card px-5 py-8 text-center text-muted-foreground text-sm">
          Your access does not include programs, so this institution's programs are not listed.
        </p>
      )}
    </Page>
  )
}

function InstitutionPending() {
  return (
    <Page width="wide">
      <Skeleton className="h-5 w-40" />
      <Skeleton className="h-[300px] rounded-xl" />
      <Skeleton className="h-[420px] rounded-xl" />
    </Page>
  )
}
