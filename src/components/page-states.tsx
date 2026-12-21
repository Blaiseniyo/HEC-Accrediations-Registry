import { Link, useRouter } from '@tanstack/react-router'
import { AlertTriangle, Hammer, SearchX } from 'lucide-react'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'

/** Shown when a page's data could not be loaded. Retry runs the page's loaders again. */
export function PageError({ title }: { title: string }) {
  const router = useRouter()
  return (
    <>
      <PageHeader title={title} />
      <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border bg-card px-8 py-12 text-center">
        <AlertTriangle className="size-6 text-warning" aria-hidden="true" />
        <p className="m-0 font-medium">This page could not be loaded.</p>
        <p className="m-0 text-muted-foreground text-small">Check your connection and try again.</p>
        <Button type="button" variant="outline" onClick={() => void router.invalidate()}>
          Retry
        </Button>
      </div>
    </>
  )
}

/** Shown for an address that matches no record, or a record that was removed. */
export function PageNotFound({ what = 'page' }: { what?: string }) {
  return (
    <div className="mx-auto mt-16 flex max-w-md flex-col items-center gap-3 rounded-xl border bg-card px-8 py-10 text-center">
      <div className="flex size-11 items-center justify-center rounded-full bg-neutral-soft text-neutral">
        <SearchX className="size-5" aria-hidden="true" />
      </div>
      <h1 className="m-0 text-card-title">This {what} could not be found</h1>
      <p className="m-0 text-muted-foreground text-sm">It may have been removed, or the link is wrong.</p>
      <Button asChild variant="outline" className="mt-2">
        <Link to="/">Go to the overview</Link>
      </Button>
    </div>
  )
}

/** Temporary page for a screen that is built in a later step. */
export function ComingSoon({ title, step }: { title: string; step: string }) {
  return (
    <div className="mx-auto mt-16 flex max-w-md flex-col items-center gap-3 rounded-xl border bg-card px-8 py-10 text-center">
      <div className="flex size-11 items-center justify-center rounded-full bg-primary-soft text-primary">
        <Hammer className="size-5" aria-hidden="true" />
      </div>
      <h1 className="m-0 text-card-title">{title}</h1>
      <p className="m-0 text-muted-foreground text-sm">This screen is being built ({step}).</p>
      <Button type="button" variant="outline" className="mt-2" onClick={() => window.history.back()}>
        Go back
      </Button>
    </div>
  )
}
