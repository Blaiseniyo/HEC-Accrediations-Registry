import { createFileRoute, Outlet } from '@tanstack/react-router'
import { AppSidebar } from '@/components/layout/app-sidebar'

export const Route = createFileRoute('/_app')({
  component: AppLayout,
})

function AppLayout() {
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <AppSidebar
        user={{ name: 'Quality Assurance', roleLabel: 'Administrator' }}
        canView={() => true}
        onSignOut={() => {}}
      />
      <main className="min-w-0 flex-1 px-5 pt-7 pb-12 md:px-10">
        <div className="mx-auto flex max-w-[1120px] flex-col gap-5">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
