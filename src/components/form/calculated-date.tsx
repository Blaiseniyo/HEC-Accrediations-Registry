import { CalendarClock } from 'lucide-react'

/** The read-only, dashed box showing a date the system calculates. */
export function CalculatedDate({ id, value, rule }: { id: string; value: string; rule: string }) {
  return (
    <output
      id={id}
      className="flex min-h-10 items-center gap-2.5 rounded-lg border border-primary-border border-dashed bg-accent px-3 py-2 text-sm"
    >
      <CalendarClock className="size-4 flex-none text-primary" aria-hidden="true" />
      <span>
        <span className="block font-semibold">{value}</span>
        <span className="block text-secondary-foreground text-xs">{rule}</span>
      </span>
    </output>
  )
}
