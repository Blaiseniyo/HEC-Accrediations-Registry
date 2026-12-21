import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { removeInstitution } from '@/server/institutions'

type Props = { id: string; name: string; programCount: number }

/** "Remove institution" with its confirmation. Blocked while the institution still has programs. */
export function RemoveInstitution({ id, name, programCount }: Props) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const blocked = programCount > 0

  async function remove() {
    setBusy(true)
    try {
      const result = await removeInstitution({ data: { id } })
      if (!result.ok) return void toast.error(result.message)
      await navigate({ to: '/institutions' })
      queryClient.removeQueries({ queryKey: ['institutions', id] })
      await queryClient.invalidateQueries({ queryKey: ['institutions'] })
      toast.success(`${name} removed`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="link" className="h-auto px-0 font-medium text-destructive">
          Remove institution
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{blocked ? 'This institution still has programs' : `Remove ${name}?`}</AlertDialogTitle>
          <AlertDialogDescription>
            {blocked ? (
              <>
                It has {programCount} {programCount === 1 ? 'program' : 'programs'}. Remove{' '}
                {programCount === 1 ? 'it' : 'them'} first, then remove the institution.
              </>
            ) : (
              'It will no longer appear in the registry. The record and its history are kept.'
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{blocked ? 'Close' : 'Cancel'}</AlertDialogCancel>
          {blocked ? (
            <AlertDialogAction asChild>
              <Link to="/institutions/$id" params={{ id }}>
                View its programs
              </Link>
            </AlertDialogAction>
          ) : (
            <AlertDialogAction variant="destructive" disabled={busy} onClick={() => void remove()}>
              Remove institution
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
