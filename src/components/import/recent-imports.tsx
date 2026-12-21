import { useQuery } from '@tanstack/react-query'
import { StatusPill } from '@/components/status-pill'
import { Button } from '@/components/ui/button'
import { formatDate } from '@/lib/dates'
import { listImports } from '@/server/import'

export const importsQuery = { queryKey: ['imports'], queryFn: () => listImports() }

const statusTone = { committed: 'success', failed: 'danger', validated: 'neutral' } as const
const statusLabel = { committed: 'Imported', failed: 'Failed, nothing changed', validated: 'Checked' } as const

/** Past imports: anyone who can view the Import page sees them. */
export function RecentImports() {
  const { data, isPending, error, refetch } = useQuery(importsQuery)
  return (
    <section className="rounded-xl border bg-card">
      <div className="px-5 pt-5 pb-3">
        <h2 className="m-0 font-semibold text-base">Past imports</h2>
      </div>
      {error ? (
        <div role="alert" className="flex items-center gap-3 px-5 pb-5 text-small">
          <span className="text-muted-foreground">Past imports could not be loaded.</span>
          <Button size="sm" variant="outline" onClick={() => void refetch()}>
            Retry
          </Button>
        </div>
      ) : isPending ? (
        <p className="m-0 px-5 pb-5 text-muted-foreground text-small">Loading…</p>
      ) : data.length === 0 ? (
        <p className="m-0 px-5 pb-5 text-muted-foreground text-small">No files have been imported yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>File</th>
                <th>What it held</th>
                <th>Institutions</th>
                <th>Programs</th>
                <th>Result</th>
                <th>By</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {data.map((batch) => (
                <tr key={batch.id}>
                  <td className="font-medium">{batch.fileName}</td>
                  <td>{batch.mode === 'institutions_only' ? 'Institutions only' : 'Institutions and programs'}</td>
                  <td className="tabular-nums">{batch.institutions}</td>
                  <td className="tabular-nums">{batch.programs}</td>
                  <td>
                    <StatusPill tone={statusTone[batch.status]}>{statusLabel[batch.status]}</StatusPill>
                  </td>
                  <td>{batch.byName ?? 'Former user'}</td>
                  <td className="tabular-nums">{formatDate(batch.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
