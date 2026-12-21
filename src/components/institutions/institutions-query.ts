import { queryOptions } from '@tanstack/react-query'
import { getInstitution, listInstitutions } from '@/server/institutions'

export const institutionsQuery = queryOptions({ queryKey: ['institutions'], queryFn: () => listInstitutions() })

export const institutionQuery = (id: string) =>
  queryOptions({ queryKey: ['institutions', id], queryFn: () => getInstitution({ data: { id } }) })
