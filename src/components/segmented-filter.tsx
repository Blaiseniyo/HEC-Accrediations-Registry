import { cn } from '@/lib/utils'

type Option<T extends string> = { value: T; label: string; count?: number }
type Props<T extends string> = { label: string; options: Option<T>[]; value: T; onChange: (value: T) => void }

/** The grey pill-shaped row of filter buttons used above tables. */
export function SegmentedFilter<T extends string>({ label, options, value, onChange }: Props<T>) {
  return (
    <fieldset
      aria-label={label}
      className="m-0 inline-flex border-0 gap-0.5 rounded-lg bg-muted p-[3px] font-medium text-small"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            'rounded-md px-3 py-1.5 text-muted-foreground transition-colors hover:text-foreground',
            'aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs',
          )}
        >
          {option.label}
          {option.count !== undefined && <span className="ml-1 tabular-nums">{option.count}</span>}
        </button>
      ))}
    </fieldset>
  )
}
