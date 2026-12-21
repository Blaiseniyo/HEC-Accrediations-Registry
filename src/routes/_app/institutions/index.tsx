import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, Link, stripSearchParams } from '@tanstack/react-router'
import { Plus, Upload } from 'lucide-react'
import { useState } from 'react'
import { z } from 'zod'
import { institutionsQuery } from '@/components/institutions/institutions-query'
import { InstitutionsTable } from '@/components/institutions/institutions-table'
import { Page } from '@/components/layout/page'
import { PageHeader } from '@/components/layout/page-header'
import { PageError } from '@/components/page-states'
import { SearchBox } from '@/components/search-box'
import { SegmentedFilter } from '@/components/segmented-filter'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { requireView } from '@/lib/route-access'
import type { InstitutionRow } from '@/server/institutions'

const tabs = [
  { value: 'all', label: 'All' },
  { value: 'public', label: 'Public' },
  { value: 'private', label: 'Private' },
  { value: 'overdue', label: 'Review overdue' },
] as const
type Tab = (typeof tabs)[number]['value']

const inTab: Record<Tab, (i: InstitutionRow) => boolean> = {
  all: () => true,
  public: (i) => i.ownership === 'public',
  private: (i) => i.ownership === 'private',
  overdue: (i) => i.reviewStatus === 'overdue',
}

// Filters live in the address so Back from an institution returns to the same view.
const defaults = { tab: 'all', q: '', page: 1 } as const
const searchSchema = z.object({
  tab: z.enum(['all', 'public', 'private', 'overdue']).default(defaults.tab).catch(defaults.tab),
  q: z.string().max(100).default(defaults.q).catch(defaults.q),
  page: z.coerce.number().int().min(1).default(defaults.page).catch(defaults.page),
})

export const Route = createFileRoute('/_app/institutions/')({
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams(defaults)] },
  beforeLoad: ({ context }) => requireView(context.user, 'institutions'),
  loader: ({ context }) => context.queryClient.ensureQueryData(institutionsQuery),
  head: () => ({ meta: [{ title: 'Institutions · Accreditation Registry' }] }),
  pendingComponent: InstitutionsPending,
  errorComponent: () => (
    <Page>
      <PageError title="Institutions" />
    </Page>
  ),
  component: InstitutionsPage,
})

function InstitutionsPage() {
  const { user } = Route.useRouteContext()
  const { tab, q, page } = Route.useSearch()
  const navigate = Route.useNavigate()
  const { data } = useSuspenseQuery(institutionsQuery)
  const canEdit = user.access.institutions.edit
  // Typed text is kept here: reading it back from the address would drop fast keystrokes.
  const [search, setSearch] = useState(q)
  const update = (next: Partial<z.infer<typeof searchSchema>>) =>
    navigate({ search: (prev) => ({ ...prev, page: 1, ...next }), replace: true })

  return (
    <Page>
      <PageHeader
        title="Institutions"
        subtitle={`${data.length} accredited higher learning ${data.length === 1 ? 'institution' : 'institutions'}`}
        actions={
          <>
            {user.access.import.view && (
              <Button asChild variant="outline">
                <Link to="/admin/import">
                  <Upload aria-hidden="true" />
                  Import data
                </Link>
              </Button>
            )}
            {canEdit && (
              <Button asChild>
                <Link to="/institutions/new">
                  <Plus aria-hidden="true" />
                  Add institution
                </Link>
              </Button>
            )}
          </>
        }
      />
      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="flex flex-wrap items-center gap-2.5 border-b px-4 py-3.5">
          <SearchBox
            label="Search institutions"
            value={search}
            onChange={(value) => {
              setSearch(value)
              update({ q: value })
            }}
            className="w-[300px]"
          />
          <SegmentedFilter label="Show" options={[...tabs]} value={tab} onChange={(value) => update({ tab: value })} />
        </div>
        <InstitutionsTable
          rows={data.filter(inTab[tab])}
          search={search}
          page={page}
          onPageChange={(next) => update({ page: next })}
          canEdit={canEdit}
        />
      </section>
      <p className="m-0 text-muted-foreground text-xs">
        Click a row or View to open an institution{canEdit && '; the pencil opens Edit'}. Next institutional review =
        last institutional review date (or accreditation date if none) + 7 years. Institutions marked “sample” are
        placeholders.
      </p>
    </Page>
  )
}

function InstitutionsPending() {
  return (
    <Page>
      <PageHeader title="Institutions" subtitle=" " />
      <Skeleton className="h-[420px] rounded-xl" />
    </Page>
  )
}
