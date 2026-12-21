import type { HistoryEntry } from '@/db/history'
import { formatDate } from '@/lib/dates'

type Props = { entries: HistoryEntry[]; labels: Record<string, string> }

/** "Change history" on the edit screens, newest first, from the audit log. */
export function HistoryCard({ entries, labels }: Props) {
  return (
    <section className="rounded-xl border bg-card p-[22px]">
      <h2 className="m-0 mb-3.5 font-semibold text-base">Change history</h2>
      {entries.length === 0 ? (
        <p className="m-0 text-muted-foreground text-small">No changes recorded yet.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0 text-small">
          {entries.map((entry) => (
            <li key={entry.id} className="flex flex-wrap justify-between gap-x-3 gap-y-0.5">
              <span>{describe(entry, labels)}</span>
              <span className="text-muted-foreground">
                {formatDate(entry.createdAt)} · {entry.actorName ?? 'Former user'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function describe(entry: HistoryEntry, labels: Record<string, string>) {
  switch (entry.action) {
    case 'create':
      return 'Created'
    case 'delete':
      return 'Removed'
    case 'import':
      return entry.fileName ? (
        <>
          Imported from <b className="font-semibold">{entry.fileName}</b>
        </>
      ) : (
        'Imported'
      )
    case 'update': {
      const names = entry.fields.map((field) => labels[field] ?? field)
      return names.length ? `Changed ${names.join(', ').toLowerCase()}` : 'Saved without changes'
    }
  }
}
