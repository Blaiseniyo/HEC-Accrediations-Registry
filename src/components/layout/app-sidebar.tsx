import { Link } from '@tanstack/react-router'
import { Building2, LayoutDashboard, LogOut, Upload, Users } from 'lucide-react'
import type { ComponentType } from 'react'

export type AppPage = 'overview' | 'institutions' | 'programs' | 'import' | 'users'

type NavItem = { page: AppPage; label: string; to: string; icon: ComponentType<{ className?: string }> }

const registryNav: NavItem[] = [
  { page: 'overview', label: 'Overview', to: '/', icon: LayoutDashboard },
  { page: 'institutions', label: 'Institutions', to: '/institutions', icon: Building2 },
]
const adminNav: NavItem[] = [
  { page: 'import', label: 'Import data', to: '/admin/import', icon: Upload },
  { page: 'users', label: 'Users & access', to: '/admin/users', icon: Users },
]

export type SidebarUser = { name: string; roleLabel: string }

type Props = {
  user: SidebarUser
  canView: (page: AppPage) => boolean
  onSignOut: () => void
}

export function AppSidebar({ user, canView, onSignOut }: Props) {
  const registry = registryNav.filter((item) => canView(item.page))
  const admin = adminNav.filter((item) => canView(item.page))

  return (
    <aside className="flex w-full flex-col gap-1 border-sidebar-border border-b bg-sidebar px-3.5 py-5 md:sticky md:top-0 md:h-screen md:w-[248px] md:shrink-0 md:border-r md:border-b-0">
      <Link to="/" className="flex items-center gap-2.5 px-2 pb-5 text-foreground no-underline hover:text-foreground">
        <img src="/hec-logo.png" alt="HEC" className="h-[34px] w-auto" />
        <div>
          <div className="font-semibold text-sm">Accreditation</div>
          <div className="text-muted-foreground text-xs">Registry</div>
        </div>
      </Link>

      <nav aria-label="Main" className="flex flex-col gap-1">
        {registry.map((item) => (
          <NavLink key={item.page} item={item} />
        ))}
        {admin.length > 0 && <div className="px-2.5 pt-4 pb-1 font-medium text-muted-foreground text-xs">Admin</div>}
        {admin.map((item) => (
          <NavLink key={item.page} item={item} />
        ))}
      </nav>

      <div className="mt-auto flex items-center gap-2.5 border-sidebar-border border-t px-2 pt-3.5">
        <div
          aria-hidden="true"
          className="flex size-8 items-center justify-center rounded-full bg-primary-soft font-semibold text-primary text-xs"
        >
          {initials(user.name)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium text-small">{user.name}</div>
          <div className="text-muted-foreground text-xs">{user.roleLabel}</div>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          aria-label="Sign out"
          className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <LogOut className="size-4" />
        </button>
      </div>
    </aside>
  )
}

function NavLink({ item }: { item: NavItem }) {
  const Icon = item.icon
  return (
    <Link
      to={item.to}
      activeOptions={{ exact: item.to === '/', includeSearch: false }}
      className="flex items-center gap-2.5 rounded-lg px-2.5 py-[9px] font-medium text-sidebar-foreground text-sm no-underline hover:bg-accent hover:text-foreground data-[status=active]:bg-primary-soft data-[status=active]:text-primary"
    >
      <Icon className="size-4" />
      {item.label}
    </Link>
  )
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const letters = words.length > 1 ? [words[0]?.[0], words.at(-1)?.[0]] : [name[0], name[1]]
  return letters.join('').toUpperCase()
}
