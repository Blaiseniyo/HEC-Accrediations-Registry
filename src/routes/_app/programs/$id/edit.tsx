import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { HistoryCard } from '@/components/history-card'
import { Breadcrumb } from '@/components/layout/breadcrumb'
import { Page } from '@/components/layout/page'
import { PageHeader } from '@/components/layout/page-header'
import { PageError, PageNotFound } from '@/components/page-states'
import { CommentsCard } from '@/components/programs/comments-card'
import { ProgramForm, programFieldLabels } from '@/components/programs/program-form'
import { programFormOptionsQuery, programHistoryQuery, programQuery } from '@/components/programs/programs-query'
import { RemoveProgram } from '@/components/programs/remove-program'
import { Skeleton } from '@/components/ui/skeleton'
import { evidenceFileLabels } from '@/lib/evidence'
import { requireEdit } from '@/lib/route-access'
import { isUuid } from '@/lib/validation/registry'

export const Route = createFileRoute('/_app/programs/$id/edit')({
  beforeLoad: ({ context }) => requireEdit(context.user, 'programs'),
  loader: async ({ context, params }) => {
    if (!isUuid(params.id)) throw notFound()
    const [program] = await Promise.all([
      context.queryClient.ensureQueryData(programQuery(params.id)),
      context.queryClient.ensureQueryData(programHistoryQuery(params.id)),
      context.queryClient.ensureQueryData(programFormOptionsQuery),
    ])
    if (!program) throw notFound()
  },
  head: () => ({ meta: [{ title: 'Edit program · Accreditation Registry' }] }),
  pendingComponent: () => (
    <Page width="form">
      <Skeleton className="h-5 w-48" />
      <Skeleton className="h-[260px] rounded-xl" />
      <Skeleton className="h-[260px] rounded-xl" />
    </Page>
  ),
  notFoundComponent: () => <PageNotFound what="program" />,
  errorComponent: () => (
    <Page width="form">
      <PageError title="Edit program" />
    </Page>
  ),
  component: EditProgramPage,
})

function EditProgramPage() {
  const { id } = Route.useParams()
  const { data } = useSuspenseQuery(programQuery(id))
  const { data: history } = useSuspenseQuery(programHistoryQuery(id))
  const { data: options } = useSuspenseQuery(programFormOptionsQuery)
  if (!data) return <PageNotFound what="program" />

  return (
    <Page width="form">
      <Breadcrumb
        institution={{ id: data.institution.id, label: data.institution.acronym ?? data.institution.name }}
        program={{ id, label: data.name }}
        current="Edit"
      />
      <PageHeader
        title="Edit program"
        subtitle="Changes are saved to the record and logged with your name and the date."
      />
      <ProgramForm
        key={data.id}
        options={options}
        existing={data}
        footerStart={<RemoveProgram id={id} name={data.name} />}
      >
        <CommentsCard programId={data.id} comments={data.comments} />
        <HistoryCard entries={history} labels={{ ...programFieldLabels, ...evidenceFileLabels }} />
      </ProgramForm>
    </Page>
  )
}
