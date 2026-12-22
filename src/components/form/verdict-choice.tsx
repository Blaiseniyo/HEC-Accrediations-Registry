import { EVIDENCE_VERDICTS, type EvidenceVerdict, verdictLabels } from '@/lib/evidence'
import { cn } from '@/lib/utils'

type Props = { label: string; value: EvidenceVerdict | null; onChange: (value: EvidenceVerdict) => void; name: string }

/** Yes / No / Not provided by institution, as bordered radio pills. */
export function VerdictChoice({ label, value, onChange, name }: Props) {
  return (
    <fieldset className="m-0 flex flex-wrap gap-2 border-0 p-0">
      <legend className="sr-only">{label}</legend>
      {EVIDENCE_VERDICTS.map((verdict) => (
        <label
          key={verdict}
          className={cn(
            'inline-flex cursor-pointer items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm',
            'has-[:checked]:border-primary has-[:checked]:bg-accent has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/40',
          )}
        >
          <input
            type="radio"
            name={name}
            value={verdict}
            checked={value === verdict}
            onChange={() => onChange(verdict)}
            className="size-4 accent-primary"
          />
          {verdictLabels[verdict]}
        </label>
      ))}
    </fieldset>
  )
}
