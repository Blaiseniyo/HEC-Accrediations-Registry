import { createFileRoute } from '@tanstack/react-router'
import { ComingSoon } from '@/components/page-states'
import { requireEdit } from '@/lib/route-access'

export const Route = createFileRoute('/_app/institutions/$id/edit')({
  beforeLoad: ({ context }) => requireEdit(context.user, 'institutions'),
  head: () => ({ meta: [{ title: 'Edit institution · Accreditation Registry' }] }),
  component: () => <ComingSoon title="Edit institution" step="step 05" />,
})
