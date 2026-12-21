import { Link, useNavigate } from '@tanstack/react-router'
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  type PaginationState,
  useReactTable,
} from '@tanstack/react-table'
import { Eye, Pencil } from 'lucide-react'
import { useMemo } from 'react'
import { StatusPill } from '@/components/status-pill'
import { Button } from '@/components/ui/button'
import { formatDate } from '@/lib/dates'
import { cn } from '@/lib/utils'
import type { InstitutionRow } from '@/server/institutions'

export const PAGE_SIZE = 25

export const ownershipLabels = { public: 'Public', private: 'Private' } as const

/** Letters for an institution's tile: the first two words, as in the design ("AU" for Adventist University). */
export function institutionInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter((word) => /^[A-Za-z]/.test(word))
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('')
}

/** Opens the row's record, unless the click was on a link or button inside the row. */
export function openOnRowClick(open: () => void) {
  return (event: React.MouseEvent) => {
    if ((event.target as HTMLElement).closest('a, button')) return
    open()
  }
}

const column = createColumnHelper<InstitutionRow>()

function columns(canEdit: boolean) {
  return [
    column.accessor('name', {
      header: 'Institution',
      meta: { width: 'w-[30%]' },
      cell: ({ row: { original: i } }) => (
        <Link
          to="/institutions/$id"
          params={{ id: i.id }}
          className="flex items-center gap-3 text-foreground no-underline"
        >
          <span
            aria-hidden="true"
            className="flex size-9 flex-none items-center justify-center rounded-lg bg-primary-soft font-semibold text-primary text-xs"
          >
            {institutionInitials(i.name)}
          </span>
          <span className="min-w-0">
            <span className="block font-medium">{i.name}</span>
            <span className="block text-muted-foreground text-xs">
              {[i.acronym, ownershipLabels[i.ownership], i.mainCampus === 'sample' ? 'sample' : null]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </span>
        </Link>
      ),
    }),
    column.accessor('accreditationDate', {
      header: 'Accredited on',
      meta: { width: 'w-[11%]' },
      cell: ({ getValue }) => formatDate(getValue()),
    }),
    column.accessor('lastReviewDate', {
      header: 'Last institutional review',
      meta: { width: 'w-[12%]' },
      cell: ({ getValue }) => formatDate(getValue()) || <span className="text-muted-foreground">Not recorded</span>,
    }),
    column.accessor('nextReviewDate', {
      header: 'Next institutional review',
      meta: { width: 'w-[13%]' },
      cell: ({ row: { original: i } }) => (
        <StatusPill tone={i.reviewStatus === 'overdue' ? 'danger' : 'success'}>
          {formatDate(i.nextReviewDate)}
          {i.reviewStatus === 'overdue' && <span className="sr-only"> (overdue)</span>}
        </StatusPill>
      ),
    }),
    column.accessor('programCount', {
      header: 'Programs',
      meta: { width: 'w-[8%]', align: 'right' },
      cell: ({ getValue }) => getValue(),
    }),
    column.accessor('overdueCount', {
      header: 'Program reviews overdue',
      meta: { width: 'w-[11%]', align: 'right' },
      cell: ({ getValue }) => (
        <span className={cn(getValue() > 0 && 'font-semibold text-destructive')}>{getValue()}</span>
      ),
    }),
    column.display({
      id: 'actions',
      header: 'Actions',
      meta: { width: 'w-[15%]', align: 'right' },
      cell: ({ row: { original: i } }) => {
        const short = i.acronym ?? i.name
        return (
          <div className="flex items-center justify-end gap-1.5">
            <Button asChild variant="outline" size="sm" className="h-[30px] px-2.5 text-small">
              <Link to="/institutions/$id" params={{ id: i.id }} aria-label={`View ${short}`}>
                <Eye aria-hidden="true" />
                View
              </Link>
            </Button>
            {canEdit && (
              <Button asChild variant="outline" size="icon" className="size-[30px]">
                <Link to="/institutions/$id/edit" params={{ id: i.id }} aria-label={`Edit ${short}`}>
                  <Pencil aria-hidden="true" />
                </Link>
              </Button>
            )}
          </div>
        )
      },
    }),
  ]
}

type Props = {
  rows: InstitutionRow[]
  search: string
  page: number
  onPageChange: (page: number) => void
  canEdit: boolean
}

export function InstitutionsTable({ rows, search, page, onPageChange, canEdit }: Props) {
  const navigate = useNavigate()
  const pagination: PaginationState = { pageIndex: page - 1, pageSize: PAGE_SIZE }
  const table = useReactTable({
    data: rows,
    columns: useMemo(() => columns(canEdit), [canEdit]),
    state: { globalFilter: search, pagination },
    globalFilterFn: (row, _column, term: string) => {
      const needle = term.trim().toLowerCase()
      const { name, acronym } = row.original
      return name.toLowerCase().includes(needle) || (acronym?.toLowerCase().includes(needle) ?? false)
    },
    onPaginationChange: (updater) => {
      const next = typeof updater === 'function' ? updater(pagination) : updater
      onPageChange(next.pageIndex + 1)
    },
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  })
  const shown = table.getRowModel().rows
  const total = table.getFilteredRowModel().rows.length
  const first = (page - 1) * PAGE_SIZE + 1

  return (
    <>
      <div className="overflow-x-auto">
        <table className="data-table min-w-[1000px]">
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => (
                  <th
                    key={header.id}
                    scope="col"
                    className={cn(header.column.columnDef.meta?.width, alignClass(header.column.columnDef.meta?.align))}
                  >
                    {flexRender(header.column.columnDef.header, header.getContext())}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr
                key={row.id}
                className="cursor-pointer"
                onClick={openOnRowClick(() => navigate({ to: '/institutions/$id', params: { id: row.original.id } }))}
              >
                {row.getVisibleCells().map((cell, index) => {
                  const Cell = index === 0 ? 'th' : 'td'
                  return (
                    <Cell
                      key={cell.id}
                      scope={index === 0 ? 'row' : undefined}
                      className={alignClass(cell.column.columnDef.meta?.align)}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </Cell>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {total === 0 && (
          <p className="m-0 px-4 py-10 text-center text-muted-foreground text-sm">
            {rows.length === 0 && !search ? 'No institutions in this view.' : 'No institutions match your search.'}
          </p>
        )}
      </div>
      {total > PAGE_SIZE && (
        <div className="flex items-center justify-between gap-3 border-t px-4 py-3 text-muted-foreground text-small">
          <span>
            {first}–{Math.min(first + PAGE_SIZE - 1, total)} of {total}
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!table.getCanPreviousPage()}
              onClick={() => table.previousPage()}
            >
              Previous
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!table.getCanNextPage()}
              onClick={() => table.nextPage()}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </>
  )
}

const alignClass = (align?: 'right' | 'center') =>
  align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : undefined

declare module '@tanstack/react-table' {
  interface ColumnMeta<TData, TValue> {
    width?: string
    align?: 'right' | 'center'
  }
}
