import { createFileRoute } from '@tanstack/react-router'
import { ComingSoon } from '@/components/page-states'
import { requireView } from '@/lib/route-access'

export const Route = createFileRoute('/_app/admin/import')({
  beforeLoad: ({ context }) => requireView(context.user, 'import'),
  head: () => ({ meta: [{ title: 'Import data · Accreditation Registry' }] }),
  component: () => <ComingSoon title="Import data" step="step 09" />,
})
