import { createFileRoute, redirect } from '@tanstack/react-router'
import { Page } from '@/components/layout/page'
import { PageHeader } from '@/components/layout/page-header'
import { formatDate } from '@/lib/dates'
import { landingPath } from '@/lib/route-access'

export const Route = createFileRoute('/_app/')({
  // Sign-in lands here; people without the Overview go to the first page they can open.
  beforeLoad: ({ context }) => {
    if (!context.user.access.overview.view) throw redirect({ href: landingPath(context.user.access) })
  },
  component: OverviewPage,
})

function OverviewPage() {
  return (
    <Page>
      <PageHeader
        title="Accreditation overview"
        subtitle={`What HEC holds today on accredited institutions and their programs · as of ${formatDate(new Date())}`}
      />
    </Page>
  )
}
