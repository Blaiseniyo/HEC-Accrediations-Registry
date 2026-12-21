import { createFileRoute } from '@tanstack/react-router'
import { ComingSoon } from '@/components/page-states'
import { requireEdit } from '@/lib/route-access'

export const Route = createFileRoute('/_app/institutions/new')({
  beforeLoad: ({ context }) => requireEdit(context.user, 'institutions'),
  head: () => ({ meta: [{ title: 'Add institution · Accreditation Registry' }] }),
  component: () => <ComingSoon title="Add institution" step="step 05" />,
})
