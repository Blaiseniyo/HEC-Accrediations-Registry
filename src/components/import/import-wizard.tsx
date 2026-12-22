import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { FileSpreadsheet, Info } from 'lucide-react'
import { useDeferredValue, useRef, useState } from 'react'
import { SegmentedFilter } from '@/components/segmented-filter'
import { StatusPill } from '@/components/status-pill'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { ImportMode, Ownership } from '@/lib/import/check'
import { type ColumnUse, IMPORT_FIELDS, importFieldLabels } from '@/lib/import/columns'
import { cn } from '@/lib/utils'
import {
  checkImport,
  commitImport,
  type ImportFileSummary,
  type ImportResult,
  readImport,
  startImport,
} from '@/server/import'
import { ImportSteps } from './import-steps'
import { importsQuery } from './recent-imports'

type LoadedFile = { batchId: string; fileName: string; type: 'xlsx' | 'csv'; summary: ImportFileSummary }

const MAX_BYTES = 10 * 1024 * 1024
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** Import data wizard (design 4.1): upload, match columns, check rows, import. */
export function ImportWizard() {
  const queryClient = useQueryClient()
  const [file, setFile] = useState<LoadedFile | null>(null)
  const [step, setStep] = useState(1)
  const [mode, setMode] = useState<ImportMode>('institutions_and_programs')
  const [columns, setColumns] = useState<ColumnUse[]>([])
  const [durations, setDurations] = useState<Record<string, string>>({})
  const [ownership, setOwnership] = useState<Ownership | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [importError, setImportError] = useState<string>()
  const [importing, setImporting] = useState(false)

  const settings = {
    mode,
    columns,
    durations: Object.fromEntries(
      Object.entries(durations)
        .map(([level, years]) => [level, Number(years)] as const)
        .filter(([, years]) => Number.isInteger(years) && years >= 1 && years <= 10),
    ),
    defaultOwnership: ownership,
  }
  // Re-checked on the server whenever a choice changes; typing a duration does not send a request per key.
  const deferredSettings = useDeferredValue(settings)
  const check = useQuery({
    queryKey: ['import-check', file?.batchId, deferredSettings],
    queryFn: async () => {
      if (!file) throw new Error('No file')
      const result = await checkImport({
        data: { batchId: file.batchId, fileName: file.fileName, settings: deferredSettings },
      })
      if (!result.ok) throw new Error(result.message)
      return result
    },
    enabled: file !== null,
    placeholderData: keepPreviousData,
  })

  function loaded(next: LoadedFile) {
    setFile(next)
    setColumns(next.summary.columns)
    setDurations(Object.fromEntries(next.summary.levels.map((l) => [String(l.level), String(l.defaultDurationYears)])))
    setOwnership(null)
    setResult(null)
    setImportError(undefined)
    setStep(2)
  }

  function reset() {
    setFile(null)
    setStep(1)
    setResult(null)
  }

  async function runImport() {
    if (!file) return
    setImporting(true)
    setImportError(undefined)
    try {
      const outcome = await commitImport({ data: { batchId: file.batchId, fileName: file.fileName, settings } })
      if (!outcome.ok) return setImportError(outcome.message)
      setResult(outcome)
      setStep(4)
      await Promise.all(
        [['institutions'], ['programs'], ['overview']].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      )
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'The import failed. Nothing was changed.')
    } finally {
      setImporting(false)
      await queryClient.invalidateQueries({ queryKey: importsQuery.queryKey })
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <ImportSteps current={step} />
      {step === 1 && <UploadStep onLoaded={loaded} />}
      {file && (step === 2 || step === 3) && (
        <div className="flex flex-wrap items-start gap-5">
          <div className="flex min-w-0 flex-[3_1_560px] flex-col gap-5">
            <FileCard file={file} mode={mode} onMode={setMode} counts={check.data?.counts} onChange={reset} />
            {step === 2 ? (
              <MatchColumns headers={file.summary.headers} columns={columns} onChange={setColumns} mode={mode} />
            ) : (
              <IssueList issues={check.data?.issues ?? []} loading={check.isFetching} />
            )}
          </div>
          <div className="flex min-w-0 flex-[2_1_320px] flex-col gap-5">
            {step === 2 && mode === 'institutions_and_programs' && !columns.includes('durationYears') && (
              <DurationCard levels={file.summary.levels} durations={durations} onChange={setDurations} />
            )}
            {step === 2 && check.data?.needsOwnership && (
              <OwnershipCard count={check.data.newInstitutions} value={ownership} onChange={setOwnership} />
            )}
            <SummaryCard step={step} check={check.data} error={check.error} loading={check.isFetching} />
            {importError && (
              <p role="alert" className="m-0 rounded-lg bg-destructive-soft px-3.5 py-2.5 text-destructive text-small">
                {importError}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2.5">
              <Button variant="outline" onClick={() => (step === 2 ? reset() : setStep(2))}>
                Back
              </Button>
              {step === 2 ? (
                <Button disabled={!check.data} onClick={() => setStep(3)}>
                  Continue to check rows
                </Button>
              ) : (
                <Button
                  disabled={importing || check.isFetching || !check.data || check.data.counts.errors > 0}
                  onClick={() => void runImport()}
                >
                  {importing ? 'Importing…' : importLabel(check.data?.counts)}
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
      {step === 4 && result && file && <ImportDone result={result} fileName={file.fileName} onAgain={reset} />}
    </div>
  )
}

function importLabel(counts?: { institutions: number; programs: number }) {
  if (!counts) return 'Import'
  return `Import ${plural(counts.institutions, 'institution')} and ${plural(counts.programs, 'program')}`
}

function UploadStep({ onLoaded }: { onLoaded: (file: LoadedFile) => void }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)

  async function choose(chosen: File | undefined) {
    if (!chosen) return
    const type = chosen.name.toLowerCase().endsWith('.xlsx')
      ? 'xlsx'
      : chosen.name.toLowerCase().endsWith('.csv')
        ? 'csv'
        : null
    if (!type) return setError('Choose an .xlsx or .csv file.')
    if (chosen.size === 0) return setError('This file is empty.')
    if (chosen.size > MAX_BYTES) return setError('This file is larger than 10 MB.')
    setError(undefined)
    setBusy(true)
    try {
      const start = await startImport({ data: { fileName: chosen.name, sizeBytes: chosen.size } })
      if (!start.ok) return setError(start.message)
      const put = await fetch(start.url, {
        method: 'PUT',
        body: chosen,
        headers: { 'Content-Type': start.contentType },
      })
      if (!put.ok) return setError('The file could not be uploaded. Try again.')
      const summary = await readImport({ data: { batchId: start.batchId, fileName: chosen.name } })
      if (!summary.ok) return setError(summary.message)
      onLoaded({ batchId: start.batchId, fileName: chosen.name, type, summary })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The file could not be read. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-6">
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
        className="sr-only"
        tabIndex={-1}
        aria-label="Choose the Excel or CSV file"
        onChange={(e) => {
          void choose(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          void choose(e.dataTransfer.files[0])
        }}
        aria-describedby="import-file-hint"
        className={cn(
          'flex w-full flex-col items-center gap-2 rounded-xl border-[1.5px] border-input border-dashed px-6 py-12 text-center',
          dragging && 'border-primary bg-primary-soft',
        )}
      >
        <FileSpreadsheet aria-hidden="true" className="size-7 text-primary" />
        <span className="font-medium text-sm">
          {busy ? (
            'Reading the file…'
          ) : (
            <>
              Drop the Excel file here or <span className="text-primary">browse</span>
            </>
          )}
        </span>
        <span id="import-file-hint" className="text-muted-foreground text-small">
          An .xlsx or .csv file, up to 10 MB. Only the first sheet is read.
        </span>
      </button>
      {error && (
        <p role="alert" className="m-0 text-destructive text-small">
          {error}
        </p>
      )}
    </section>
  )
}

type FileCardProps = {
  file: LoadedFile
  mode: ImportMode
  onMode: (mode: ImportMode) => void
  counts?: { institutions: number; programs: number }
  onChange: () => void
}

function FileCard({ file, mode, onMode, counts, onChange }: FileCardProps) {
  return (
    <section className="flex flex-wrap items-center gap-3.5 rounded-xl border bg-card p-5">
      <div
        aria-hidden="true"
        className="flex h-11 w-10 flex-none items-center justify-center rounded-lg bg-success-soft font-semibold text-[11px] text-success uppercase"
      >
        {file.type}
      </div>
      <div className="min-w-[180px] flex-1">
        <div className="font-semibold text-sm">{file.fileName}</div>
        <div className="text-muted-foreground text-small">
          {plural(file.summary.sheetCount, 'sheet')}
          {counts && ` · ${plural(counts.institutions, 'institution')} · ${plural(counts.programs, 'program row')}`}
        </div>
      </div>
      <SegmentedFilter
        label="What this file holds"
        value={mode}
        onChange={onMode}
        options={[
          { value: 'institutions_only', label: 'Institutions only' },
          { value: 'institutions_and_programs', label: 'Institutions and programs' },
        ]}
      />
      <Button variant="link" className="px-2" onClick={onChange}>
        Change file
      </Button>
    </section>
  )
}

type MatchProps = {
  headers: string[]
  columns: ColumnUse[]
  onChange: (columns: ColumnUse[]) => void
  mode: ImportMode
}

function MatchColumns({ headers, columns, onChange, mode }: MatchProps) {
  function choose(index: number, use: ColumnUse) {
    // A field comes from one column only: taking it here releases it elsewhere.
    onChange(
      columns.map((current, i) => (i === index ? use : current === use && use !== 'ignore' ? 'ignore' : current)),
    )
  }
  const calculated = headers.filter((_, i) => columns[i] === 'calculated')
  const needsDuration = mode === 'institutions_and_programs' && !columns.includes('durationYears')

  return (
    <section className="rounded-xl border bg-card">
      <div className="px-5 pt-5 pb-3">
        <h2 className="m-0 font-semibold text-base">Match spreadsheet columns to registry fields</h2>
        <p className="m-0 mt-0.5 text-muted-foreground text-small">
          Matched automatically from the HEC template headers. Change any that are wrong.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Column in the spreadsheet</th>
              <th>Registry field</th>
              <th>
                <span className="sr-only">Match</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {headers.map((header, index) => {
              const use = columns[index] ?? 'ignore'
              if (use === 'calculated') return null
              return (
                // biome-ignore lint/suspicious/noArrayIndexKey: columns are fixed by the file; headers may repeat
                <tr key={index}>
                  <td className="font-mono text-small">{header || `Column ${index + 1}`}</td>
                  <td>
                    <Select value={use} onValueChange={(value) => choose(index, value as ColumnUse)}>
                      <SelectTrigger className="w-full min-w-[220px]" aria-label={`Registry field for ${header}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ignore">Not imported</SelectItem>
                        {IMPORT_FIELDS.map((field) => (
                          <SelectItem key={field} value={field}>
                            {importFieldLabels[field]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </td>
                  <td>
                    {use === 'ignore' ? (
                      <StatusPill tone="neutral">Not imported</StatusPill>
                    ) : (
                      <StatusPill tone="success">Matched</StatusPill>
                    )}
                  </td>
                </tr>
              )
            })}
            {calculated.length > 0 && (
              <tr>
                <td className="font-mono text-small">{calculated.join(' · ')}</td>
                <td className="text-muted-foreground text-small">Not imported: the system calculates these</td>
                <td>
                  <StatusPill tone="neutral">Calculated</StatusPill>
                </td>
              </tr>
            )}
            {needsDuration && (
              <tr>
                <td className="text-muted-foreground text-small">— not in file —</td>
                <td className="text-small">{importFieldLabels.durationYears}</td>
                <td>
                  <StatusPill tone="warning">Needs a value</StatusPill>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

type DurationProps = {
  levels: ImportFileSummary['levels']
  durations: Record<string, string>
  onChange: (durations: Record<string, string>) => void
}

function DurationCard({ levels, durations, onChange }: DurationProps) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-5">
      <h2 className="m-0 font-semibold text-base">Program duration</h2>
      <p className="m-0 text-secondary-foreground text-small">
        The spreadsheet has no duration column. Set a default per level now; you can change single programs later.
      </p>
      {levels.length === 0 && <p className="m-0 text-muted-foreground text-small">No levels found in the file.</p>}
      {levels.map((level) => {
        const id = `duration-${level.level}`
        const value = durations[String(level.level)] ?? ''
        const years = Number(value)
        const invalid = !Number.isInteger(years) || years < 1 || years > 10
        return (
          <div key={level.level} className="flex items-center gap-3">
            <label htmlFor={id} className="flex-1 text-sm">
              Level {level.level} · {level.name}
            </label>
            <Input
              id={id}
              inputMode="numeric"
              className="w-16 text-right tabular-nums"
              value={value}
              aria-invalid={invalid}
              onChange={(e) => onChange({ ...durations, [String(level.level)]: e.target.value })}
            />
            <span className="text-muted-foreground text-sm">years</span>
          </div>
        )
      })}
    </section>
  )
}

type OwnershipProps = { count: number; value: Ownership | null; onChange: (value: Ownership) => void }

/** The HEC file has no Ownership column, but every institution needs one (see DECISIONS D-016). */
function OwnershipCard({ count, value, onChange }: OwnershipProps) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-5">
      <h2 className="m-0 font-semibold text-base">Ownership</h2>
      <p className="m-0 text-secondary-foreground text-small">
        The spreadsheet has no ownership column and {plural(count, 'institution is', 'institutions are')} new. Choose
        their ownership; you can change single institutions later.
      </p>
      <SegmentedFilter
        label="Ownership of new institutions"
        value={value ?? ('' as Ownership)}
        onChange={onChange}
        options={[
          { value: 'public', label: 'Public' },
          { value: 'private', label: 'Private' },
        ]}
      />
    </section>
  )
}

type SummaryProps = {
  step: number
  check?: {
    counts: {
      institutions: number
      programs: number
      evidenceNo: number
      noDates: number
      errors: number
      warnings: number
    }
  }
  error: Error | null
  loading: boolean
}

function SummaryCard({ step, check, error, loading }: SummaryProps) {
  const counts = check?.counts
  const rows: [string, number | undefined, boolean?][] = [
    ['Institutions', counts?.institutions],
    ['Programs', counts?.programs],
    ['Programs with evidence answered No', counts?.evidenceNo],
    ['Programs with no dates', counts?.noDates],
  ]
  if (step === 3 || (counts?.errors ?? 0) > 0) rows.push(['Rows with errors', counts?.errors, true])
  return (
    <section className="flex flex-col gap-2.5 rounded-xl border bg-card p-5" aria-busy={loading}>
      <h2 className="m-0 mb-1 font-semibold text-base">What will be imported</h2>
      {error ? (
        <p role="alert" className="m-0 text-destructive text-small">
          {error.message}
        </p>
      ) : (
        <dl className="m-0 flex flex-col gap-2">
          {rows.map(([label, value, danger]) => (
            <div key={label} className="flex justify-between gap-3 text-sm">
              <dt>{label}</dt>
              <dd className={cn('m-0 font-semibold tabular-nums', danger && value ? 'text-destructive' : '')}>
                {value ?? '…'}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <p className="m-0 mt-1.5 flex gap-2 rounded-lg bg-warning-soft px-3 py-2.5 text-small text-warning">
        <Info aria-hidden="true" className="mt-0.5 size-4 flex-none" />
        {step === 3 && counts && counts.errors > 0
          ? 'Rows with errors block the import. Fix them in the spreadsheet, then choose the file again.'
          : 'Rows are imported as they are and flagged for follow-up. Nothing is changed in your spreadsheet.'}
      </p>
    </section>
  )
}

function IssueList({
  issues,
  loading,
}: {
  issues: { row: number; severity: 'error' | 'warning'; message: string }[]
  loading: boolean
}) {
  return (
    <section className="rounded-xl border bg-card" aria-busy={loading}>
      <div className="px-5 pt-5 pb-3">
        <h2 className="m-0 font-semibold text-base">Check rows</h2>
        <p className="m-0 mt-0.5 text-muted-foreground text-small">
          Errors block the import. Warnings are imported and flagged for follow-up.
        </p>
      </div>
      {issues.length === 0 ? (
        <p className="m-0 px-5 pb-5 text-small">{loading ? 'Checking…' : 'Every row can be imported as it is.'}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Row</th>
                <th>Type</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody>
              {issues.map((issue, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: a row can have several issues; order is stable
                <tr key={i}>
                  <td className="tabular-nums">{issue.row}</td>
                  <td>
                    {issue.severity === 'error' ? (
                      <StatusPill tone="danger">Error</StatusPill>
                    ) : (
                      <StatusPill tone="warning">Warning</StatusPill>
                    )}
                  </td>
                  <td>{issue.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function ImportDone({ result, fileName, onAgain }: { result: ImportResult; fileName: string; onAgain: () => void }) {
  const created = result.institutions.filter((i) => i.created).length
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-6" aria-live="polite">
      <div>
        <h2 className="m-0 font-semibold text-base">Import complete</h2>
        <p className="m-0 mt-1 text-secondary-foreground text-sm">
          From {fileName}: {plural(created, 'institution')} added and {result.institutions.length - created} already in
          the registry (updated where the file differs); {plural(result.programsCreated, 'program')} added and{' '}
          {plural(result.programsUpdated, 'program')} updated. Each change is in the record's history.
        </p>
      </div>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {result.institutions.map((institution) => (
          <li key={institution.id} className="flex items-center gap-2.5 text-sm">
            <Link
              to="/institutions/$id"
              params={{ id: institution.id }}
              className="font-medium text-primary hover:underline"
            >
              {institution.name}
            </Link>
            <StatusPill tone={institution.created ? 'success' : 'neutral'}>
              {institution.created ? 'Added' : 'Existing'}
            </StatusPill>
          </li>
        ))}
      </ul>
      <div className="flex gap-2.5">
        <Button variant="outline" onClick={onAgain}>
          Import another file
        </Button>
        <Button asChild>
          <Link to="/institutions">Go to institutions</Link>
        </Button>
      </div>
    </section>
  )
}
