import { Link } from '@tanstack/react-router'

type Props = {
  current: string
  institution?: { id: string; label: string }
  program?: { id: string; label: string }
}

/** Institutions / <institution> / <program> / <current page>. */
export function Breadcrumb({ current, institution, program }: Props) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-muted-foreground text-sm">
      <Link to="/institutions" className="text-muted-foreground no-underline hover:text-foreground">
        Institutions
      </Link>
      {institution && (
        <>
          <span aria-hidden="true">/</span>
          <Link
            to="/institutions/$id"
            params={{ id: institution.id }}
            className="text-muted-foreground no-underline hover:text-foreground"
          >
            {institution.label}
          </Link>
        </>
      )}
      {program && (
        <>
          <span aria-hidden="true">/</span>
          <Link
            to="/programs/$id"
            params={{ id: program.id }}
            className="text-muted-foreground no-underline hover:text-foreground"
          >
            {program.label}
          </Link>
        </>
      )}
      <span aria-hidden="true">/</span>
      <span aria-current="page" className="font-medium text-foreground">
        {current}
      </span>
    </nav>
  )
}
