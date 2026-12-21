import { createFileRoute, Link } from '@tanstack/react-router'
import { ShieldOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { landingPath } from '@/lib/route-access'

export const Route = createFileRoute('/_app/no-access')({
  head: () => ({ meta: [{ title: 'No access · Accreditation Registry' }] }),
  component: NoAccessPage,
})

function NoAccessPage() {
  const { user } = Route.useRouteContext()
  const home = landingPath(user.access)
  return (
    <div className="mx-auto mt-16 flex max-w-md flex-col items-center gap-3 rounded-xl border bg-card px-8 py-10 text-center">
      <div className="flex size-11 items-center justify-center rounded-full bg-neutral-soft text-neutral">
        <ShieldOff className="size-5" aria-hidden="true" />
      </div>
      <h1 className="m-0 text-card-title">You don't have access to this page</h1>
      <p className="m-0 text-muted-foreground text-sm">
        Ask an administrator in the Quality Assurance unit if you need it for your work.
      </p>
      {home !== '/no-access' && (
        <Button asChild variant="outline" className="mt-2">
          <Link to={home}>Go to my pages</Link>
        </Button>
      )}
    </div>
  )
}
