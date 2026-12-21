import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { Page } from '@/components/layout/page'
import { PageHeader } from '@/components/layout/page-header'
import { PageError } from '@/components/page-states'
import { Skeleton } from '@/components/ui/skeleton'
import { type PasswordLink, PasswordLinkDialog } from '@/components/users/password-link-dialog'
import { UserPanel } from '@/components/users/user-panel'
import { usersQuery } from '@/components/users/users-query'
import { UsersTable } from '@/components/users/users-table'
import { requireView } from '@/lib/route-access'

export const Route = createFileRoute('/_app/admin/users')({
  beforeLoad: ({ context }) => requireView(context.user, 'users'),
  loader: ({ context }) => context.queryClient.ensureQueryData(usersQuery),
  head: () => ({ meta: [{ title: 'Users & access · Accreditation Registry' }] }),
  pendingComponent: UsersPending,
  errorComponent: () => (
    <Page width="wide">
      <PageError title="Users & access" />
    </Page>
  ),
  component: UsersPage,
})

const subtitle = 'Add HEC staff and choose which pages they can see or edit.'

function UsersPage() {
  const { user: currentUser } = Route.useRouteContext()
  const { data } = useSuspenseQuery(usersQuery)
  const [editingId, setEditingId] = useState<string>()
  const [link, setLink] = useState<PasswordLink | null>(null)
  const canEdit = currentUser.access.users.edit
  const editing = data.users.find((u) => u.id === editingId)

  return (
    <Page width="wide">
      <PageHeader title="Users & access" subtitle={subtitle} />
      <div className="flex flex-wrap items-start gap-5">
        <UsersTable
          users={data.users}
          selectedId={editingId}
          onEdit={canEdit ? (user) => setEditingId(user.id) : undefined}
        />
        {canEdit && (
          <UserPanel
            key={editing?.id ?? 'new'}
            editing={editing}
            currentUser={currentUser}
            allowedDomain={data.allowedDomain}
            onDone={() => setEditingId(undefined)}
            onLink={setLink}
          />
        )}
      </div>
      <PasswordLinkDialog value={link} onClose={() => setLink(null)} />
    </Page>
  )
}

function UsersPending() {
  return (
    <Page width="wide">
      <PageHeader title="Users & access" subtitle={subtitle} />
      <div className="flex flex-wrap items-start gap-5">
        <Skeleton className="h-[360px] min-w-0 flex-[3_1_560px] rounded-xl" />
        <Skeleton className="h-[520px] min-w-0 flex-[2_1_360px] rounded-xl" />
      </div>
    </Page>
  )
}
