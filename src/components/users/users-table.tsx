import { Pencil, Search } from 'lucide-react'
import { useState } from 'react'
import { initials } from '@/components/layout/app-sidebar'
import { type PillTone, StatusPill } from '@/components/status-pill'
import { accessSummary, roleLabels, type UserRole } from '@/lib/roles'
import type { UserRow } from '@/server/users'

const roleTones: Record<UserRole, PillTone> = { admin: 'success', editor: 'primary', viewer: 'neutral' }

function statusOf(user: UserRow): { label: string; tone: PillTone } {
  if (user.status === 'disabled') return { label: 'Disabled', tone: 'neutral' }
  return user.invited ? { label: 'Invited', tone: 'warning' } : { label: 'Active', tone: 'success' }
}

type Props = { users: UserRow[]; selectedId?: string; onEdit?: (user: UserRow) => void }

export function UsersTable({ users, selectedId, onEdit }: Props) {
  const [search, setSearch] = useState('')
  const term = search.trim().toLowerCase()
  const shown = term
    ? users.filter((u) => u.name.toLowerCase().includes(term) || u.email.toLowerCase().includes(term))
    : users
  const withAccess = users.filter((u) => u.status === 'active').length

  return (
    <section className="min-w-0 flex-[3_1_560px] overflow-hidden rounded-xl border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-[18px]">
        <div>
          <h2 className="m-0 font-semibold text-base">Users</h2>
          <p className="m-0 mt-0.5 text-muted-foreground text-small">
            {withAccess} {withAccess === 1 ? 'person has' : 'people have'} access
          </p>
        </div>
        <label className="flex h-9 w-[220px] items-center gap-2 rounded-lg border border-input px-2.5 text-muted-foreground">
          <Search className="size-4 shrink-0" aria-hidden="true" />
          <input
            type="search"
            placeholder="Search users"
            aria-label="Search users"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full border-0 bg-transparent text-foreground text-sm outline-none"
          />
        </label>
      </div>
      <div className="overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col" className="w-[36%]">
                Name
              </th>
              <th scope="col" className="w-[15%]">
                Role
              </th>
              <th scope="col" className="w-[33%]">
                Page access
              </th>
              <th scope="col" className="w-[11%]">
                Status
              </th>
              <th scope="col" className="w-[5%]">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((user) => {
              const status = statusOf(user)
              return (
                <tr
                  key={user.id}
                  aria-selected={user.id === selectedId}
                  className={onEdit ? 'cursor-pointer aria-selected:[&>*]:bg-accent' : undefined}
                  onClick={onEdit ? () => onEdit(user) : undefined}
                >
                  <th scope="row">
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden="true"
                        className="flex size-8 flex-none items-center justify-center rounded-full bg-primary-soft font-semibold text-primary text-xs"
                      >
                        {initials(user.name)}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{user.name}</span>
                        <span className="block truncate text-muted-foreground text-xs">{user.email}</span>
                      </span>
                    </div>
                  </th>
                  <td>
                    <StatusPill tone={roleTones[user.role]}>{roleLabels[user.role]}</StatusPill>
                  </td>
                  <td className="text-secondary-foreground text-small">{accessSummary(user.role, user.access)}</td>
                  <td>
                    <StatusPill tone={status.tone}>{status.label}</StatusPill>
                  </td>
                  <td className="text-right">
                    {onEdit && (
                      <button
                        type="button"
                        aria-label={`Edit ${user.name}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          onEdit(user)
                        }}
                        className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
                      >
                        <Pencil className="size-4" aria-hidden="true" />
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
            {shown.length === 0 && (
              <tr>
                <td colSpan={5} className="py-10 text-center text-muted-foreground">
                  No users match “{search.trim()}”.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}
