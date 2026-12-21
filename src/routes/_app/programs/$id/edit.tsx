import { createFileRoute } from '@tanstack/react-router'
import { ComingSoon } from '@/components/page-states'
import { requireEdit } from '@/lib/route-access'

export const Route = createFileRoute('/_app/programs/$id/edit')({
  beforeLoad: ({ context }) => requireEdit(context.user, 'programs'),
  head: () => ({ meta: [{ title: 'Edit program · Accreditation Registry' }] }),
  component: () => <ComingSoon title="Edit program" step="step 06" />,
})
