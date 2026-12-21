import { createFileRoute } from '@tanstack/react-router'
import { PageHeader } from '@/components/layout/page-header'
import { formatDate } from '@/lib/dates'

export const Route = createFileRoute('/_app/')({
  component: OverviewPage,
})

function OverviewPage() {
  return (
    <PageHeader
      title="Accreditation overview"
      subtitle={`What HEC holds today on accredited institutions and their programs · as of ${formatDate(new Date())}`}
    />
  )
}
