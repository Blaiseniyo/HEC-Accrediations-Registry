import { createFileRoute } from '@tanstack/react-router'
import { InstitutionForm } from '@/components/institutions/institution-form'
import { Breadcrumb } from '@/components/layout/breadcrumb'
import { Page } from '@/components/layout/page'
import { PageHeader } from '@/components/layout/page-header'
import { requireEdit } from '@/lib/route-access'

export const Route = createFileRoute('/_app/institutions/new')({
  beforeLoad: ({ context }) => requireEdit(context.user, 'institutions'),
  head: () => ({ meta: [{ title: 'Add institution · Accreditation Registry' }] }),
  component: AddInstitutionPage,
})

function AddInstitutionPage() {
  return (
    <Page width="form">
      <Breadcrumb current="Add institution" />
      <PageHeader
        title="Add institution"
        subtitle="Record an accredited higher learning institution. Its programs are added after saving."
      />
      <InstitutionForm />
    </Page>
  )
}
