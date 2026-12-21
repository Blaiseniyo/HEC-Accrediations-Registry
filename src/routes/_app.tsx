import { createFileRoute, Outlet, redirect, useRouter } from '@tanstack/react-router'
import { AppSidebar } from '@/components/layout/app-sidebar'
import { authClient } from '@/lib/auth-client'
import { roleLabels } from '@/lib/roles'
import { getCurrentUser } from '@/server/session'

export const Route = createFileRoute('/_app')({
  // Runs on every navigation into the signed-in area, so an expired or revoked
  // session (or a Back press after sign-out) always lands on the sign-in page.
  beforeLoad: async ({ location }) => {
    const user = await getCurrentUser()
    if (!user) throw redirect({ to: '/login', search: { redirect: location.href } })
    return { user }
  },
  component: AppLayout,
})

function AppLayout() {
  const { user } = Route.useRouteContext()
  const router = useRouter()

  async function signOut() {
    await authClient.signOut()
    router.options.context.queryClient.clear() // drop every cached record
    await router.navigate({ to: '/login', replace: true })
  }

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <AppSidebar
        user={{ name: user.name, roleLabel: roleLabels[user.role] }}
        canView={() => true}
        onSignOut={() => void signOut()}
      />
      <main className="min-w-0 flex-1 px-5 pt-7 pb-12 md:px-10">
        <div className="mx-auto flex max-w-[1120px] flex-col gap-5">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
