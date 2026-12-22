import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

export const IMPORT_STEPS = ['Upload file', 'Match columns', 'Check rows', 'Import'] as const

/** The four-step bar of design 4.1: done steps get a tick, the current one an outlined number. */
export function ImportSteps({ current }: { current: number }) {
  return (
    <ol className="m-0 flex list-none gap-4 p-0" aria-label="Import steps">
      {IMPORT_STEPS.map((label, index) => {
        const step = index + 1
        const done = step < current || (step === 4 && current === 4)
        const active = step === current && !done
        return (
          <li
            key={label}
            aria-current={active ? 'step' : undefined}
            className={cn(
              'flex flex-1 items-center gap-2.5 border-t-[3px] pt-3 font-medium text-sm',
              step <= current ? 'border-primary text-foreground' : 'border-input text-muted-foreground',
            )}
          >
            <span
              className={cn(
                'inline-flex size-[26px] flex-none items-center justify-center rounded-full font-semibold text-xs',
                done && 'bg-primary text-primary-foreground',
                active && 'border-2 border-primary text-primary',
                !done && !active && 'border-2 border-input text-muted-foreground',
              )}
            >
              {done ? <Check aria-hidden="true" className="size-3.5" /> : step}
            </span>
            <span className="max-sm:sr-only">{label}</span>
            {done && <span className="sr-only">(done)</span>}
          </li>
        )
      })}
    </ol>
  )
}
