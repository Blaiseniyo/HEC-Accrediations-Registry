import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, Link, notFound } from '@tanstack/react-router'
import { InstitutionSummary } from '@/components/institutions/institution-summary'
import { institutionQuery } from '@/components/institutions/institutions-query'
import { ProgramsTable } from '@/components/institutions/programs-table'
import { Page } from '@/components/layout/page'
import { PageError, PageNotFound } from '@/components/page-states'
import { Skeleton } from '@/components/ui/skeleton'
import { requireView } from '@/lib/route-access'

export const Route = createFileRoute('/_app/institutions/$id/')({
  beforeLoad: ({ context }) => requireView(context.user, 'institutions'),
  loader: async ({ context, params }) => {
    // A malformed id would be refused by the server's validation; treat it as not found.
    if (!/^[0-9a-f-]{36}$/i.test(params.id)) throw notFound()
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
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-muted-foreground text-sm">
        <Link to="/institutions" className="text-muted-foreground no-underline hover:text-foreground">
          Institutions
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page" className="font-medium text-foreground">
          {data.acronym ?? data.name}
        </span>
      </nav>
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
