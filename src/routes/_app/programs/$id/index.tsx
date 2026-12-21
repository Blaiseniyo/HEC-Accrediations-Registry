import { createFileRoute } from '@tanstack/react-router'
import { ComingSoon } from '@/components/page-states'
import { requireView } from '@/lib/route-access'

export const Route = createFileRoute('/_app/programs/$id/')({
  beforeLoad: ({ context }) => requireView(context.user, 'programs'),
  head: () => ({ meta: [{ title: 'Program details · Accreditation Registry' }] }),
  component: () => <ComingSoon title="Program details" step="step 06" />,
})
