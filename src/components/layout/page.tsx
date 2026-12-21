import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

// Content widths used by the design: forms 860px, most pages 1120px, Users and Import 1240px.
const widths = { form: 'max-w-[860px]', default: 'max-w-[1120px]', wide: 'max-w-[1240px]' } as const

export function Page({ width = 'default', children }: { width?: keyof typeof widths; children: ReactNode }) {
  return <div className={cn('mx-auto flex flex-col gap-5', widths[width])}>{children}</div>
}
