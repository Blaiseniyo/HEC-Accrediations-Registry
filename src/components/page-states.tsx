import { useRouter } from '@tanstack/react-router'
import { AlertTriangle } from 'lucide-react'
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
