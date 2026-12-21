import { Search } from 'lucide-react'
import { cn } from '@/lib/utils'

type Props = { label: string; value: string; onChange: (value: string) => void; className?: string }

/** The search field used above tables. The placeholder doubles as its accessible name. */
export function SearchBox({ label, value, onChange, className }: Props) {
  return (
    <label
      className={cn(
        'flex h-9 items-center gap-2 rounded-lg border border-input px-2.5 text-muted-foreground focus-within:ring-2 focus-within:ring-ring/40',
        className,
      )}
    >
      <Search className="size-4 shrink-0" aria-hidden="true" />
      <input
        type="search"
        placeholder={label}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full border-0 bg-transparent text-foreground text-sm outline-none"
      />
    </label>
  )
}
