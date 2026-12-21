import { queryOptions } from '@tanstack/react-query'
import { getInstitution, getInstitutionHistory, listInstitutions } from '@/server/institutions'

export const institutionsQuery = queryOptions({ queryKey: ['institutions'], queryFn: () => listInstitutions() })

export const institutionQuery = (id: string) =>
  queryOptions({ queryKey: ['institutions', id], queryFn: () => getInstitution({ data: { id } }) })

export const institutionHistoryQuery = (id: string) =>
  queryOptions({ queryKey: ['institutions', id, 'history'], queryFn: () => getInstitutionHistory({ data: { id } }) })
