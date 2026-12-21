import { createFileRoute } from '@tanstack/react-router'
import { ImportWizard } from '@/components/import/import-wizard'
import { RecentImports } from '@/components/import/recent-imports'
import { TemplateButtons } from '@/components/import/template-buttons'
import { Page } from '@/components/layout/page'
import { PageHeader } from '@/components/layout/page-header'
import { requireView } from '@/lib/route-access'

export const Route = createFileRoute('/_app/admin/import')({
  beforeLoad: ({ context }) => requireView(context.user, 'import'),
  head: () => ({ meta: [{ title: 'Import data · Accreditation Registry' }] }),
  component: ImportPage,
})

function ImportPage() {
  const { user } = Route.useRouteContext()
  const canEdit = user.access.import.edit
  return (
    <Page width="wide">
      <PageHeader
        title="Import data"
        subtitle="Bring existing Excel records into the registry. Used mainly when the system starts."
        actions={<TemplateButtons />}
      />
      {canEdit ? (
        <ImportWizard />
      ) : (
        <p className="m-0 rounded-xl border bg-card p-5 text-secondary-foreground text-sm">
          You can see past imports and download the templates. Importing a file needs edit access to Import data.
        </p>
      )}
      <RecentImports />
    </Page>
  )
}
