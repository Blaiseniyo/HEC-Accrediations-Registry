import { createFileRoute } from '@tanstack/react-router'
import { ComingSoon } from '@/components/page-states'
import { requireEdit } from '@/lib/route-access'

export const Route = createFileRoute('/_app/institutions/$id/programs/new')({
  beforeLoad: ({ context }) => requireEdit(context.user, 'programs'),
  head: () => ({ meta: [{ title: 'Add program · Accreditation Registry' }] }),
  component: () => <ComingSoon title="Add program" step="step 06" />,
})
