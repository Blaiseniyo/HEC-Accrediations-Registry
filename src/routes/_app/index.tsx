import { queryOptions, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { Download } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Page } from '@/components/layout/page'
import { PageHeader } from '@/components/layout/page-header'
import { LevelCard, ReviewStatusCard, StatCard } from '@/components/overview/overview-cards'
import { OverviewTable } from '@/components/overview/overview-table'
import { PageError } from '@/components/page-states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate } from '@/lib/dates'
import { saveBase64File, XLSX_TYPE } from '@/lib/download'
import { landingPath } from '@/lib/route-access'
import { downloadOverviewReport, getOverview } from '@/server/overview'

// Under "institutions" so that every save that refreshes institutions also refreshes these figures.
const overviewQuery = queryOptions({ queryKey: ['institutions', 'overview'], queryFn: () => getOverview() })

export const Route = createFileRoute('/_app/')({
  // Sign-in lands here; people without the Overview go to the first page they can open.
  beforeLoad: ({ context }) => {
    if (!context.user.access.overview.view) throw redirect({ href: landingPath(context.user.access) })
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(overviewQuery),
  head: () => ({ meta: [{ title: 'Overview · Accreditation Registry' }] }),
  pendingComponent: OverviewPending,
  component: OverviewPage,
  errorComponent: () => (
    <Page>
      <PageError title="Accreditation overview" />
    </Page>
  ),
})

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

function OverviewPage() {
  const { user } = Route.useRouteContext()
  const { data: o } = useSuspenseQuery(overviewQuery)
  return (
    <Page>
      <PageHeader
        title="Accreditation overview"
        subtitle={`What HEC holds today on accredited institutions and their programs · as of ${formatDate(o.today)}`}
        actions={<DownloadReport />}
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Accredited institutions"
          value={o.institutions}
          note={`${plural(o.institutionsOverdue, 'institutional review')} overdue`}
        />
        <StatCard
          label="Accredited programs"
          value={o.programs}
          note={`${o.bachelorsHonours} at Bachelor's (Honours) level`}
        />
        <StatCard
          label="Program reviews overdue"
          value={o.programsOverdue}
          note="Past last approval + (duration + 2) years"
          accent="danger"
        />
        <StatCard
          label="Evidence issues"
          value={o.evidenceIssues}
          note="Evidence 1 or 2 answered No or not provided"
          accent="warning"
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <ReviewStatusCard byStatus={o.byStatus} total={o.programs} />
        <LevelCard byLevel={o.byLevel} />
      </div>
      <OverviewTable rows={o.table} canOpen={user.access.institutions.view} canEdit={user.access.institutions.edit} />
      <p className="m-0 text-muted-foreground text-small">
        Institutional review = accreditation date, or last review date, + 7 years.
      </p>
    </Page>
  )
}

function OverviewPending() {
  return (
    <Page>
      <PageHeader title="Accreditation overview" subtitle=" " />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {['institutions', 'programs', 'overdue', 'evidence'].map((card) => (
          <Skeleton key={card} className="h-[132px] rounded-xl" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-[264px] rounded-xl" />
        <Skeleton className="h-[264px] rounded-xl" />
      </div>
      <Skeleton className="h-[420px] rounded-xl" />
    </Page>
  )
}

function DownloadReport() {
  const [busy, setBusy] = useState(false)
  async function download() {
    setBusy(true)
    try {
      saveBase64File(await downloadOverviewReport(), 'HEC accreditation overview.xlsx', XLSX_TYPE)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The report could not be downloaded. Try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Button variant="outline" disabled={busy} onClick={() => void download()}>
      <Download aria-hidden="true" />
      {busy ? 'Preparing…' : 'Download report'}
    </Button>
  )
}
