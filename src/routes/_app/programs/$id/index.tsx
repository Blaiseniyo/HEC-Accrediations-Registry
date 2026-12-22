import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { Breadcrumb } from '@/components/layout/breadcrumb'
import { Page } from '@/components/layout/page'
import { PageError, PageNotFound } from '@/components/page-states'
import { CommentsCard } from '@/components/programs/comments-card'
import { AccreditationRecord, ProgramEvidence, ProgramHeader, Timeline } from '@/components/programs/program-details'
import { programQuery } from '@/components/programs/programs-query'
import { Skeleton } from '@/components/ui/skeleton'
import { requireView } from '@/lib/route-access'
import { isUuid } from '@/lib/validation/registry'

export const Route = createFileRoute('/_app/programs/$id/')({
  beforeLoad: ({ context }) => requireView(context.user, 'programs'),
  loader: async ({ context, params }) => {
    if (!isUuid(params.id)) throw notFound()
    const program = await context.queryClient.ensureQueryData(programQuery(params.id))
    if (!program) throw notFound()
    return { title: program.name }
  },
  head: ({ loaderData }) => ({ meta: [{ title: `${loaderData?.title ?? 'Program'} · Accreditation Registry` }] }),
  pendingComponent: () => (
    <Page>
      <Skeleton className="h-5 w-48" />
      <Skeleton className="h-[150px] rounded-xl" />
      <Skeleton className="h-[320px] rounded-xl" />
    </Page>
  ),
  notFoundComponent: () => <PageNotFound what="program" />,
  errorComponent: () => (
    <Page>
      <PageError title="Program" />
    </Page>
  ),
  component: ProgramPage,
})

function ProgramPage() {
  const { id } = Route.useParams()
  const { user } = Route.useRouteContext()
  const { data } = useSuspenseQuery(programQuery(id))
  if (!data) return <PageNotFound what="program" />

  return (
    <Page>
      <Breadcrumb
        institution={{ id: data.institution.id, label: data.institution.acronym ?? data.institution.name }}
        current="Program"
      />
      <ProgramHeader program={data} canEdit={user.access.programs.edit} />
      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[3_1_480px] flex-col gap-5">
          <AccreditationRecord program={data} />
          <Timeline program={data} />
        </div>
        <div className="flex min-w-0 flex-[2_1_340px] flex-col gap-5">
          <ProgramEvidence program={data} />
          <CommentsCard programId={data.id} comments={data.comments} />
        </div>
      </div>
    </Page>
  )
}
