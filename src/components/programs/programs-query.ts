import { queryOptions } from '@tanstack/react-query'
import { getProgram, getProgramFormOptions, getProgramHistory } from '@/server/programs'

export const programQuery = (id: string) =>
  queryOptions({ queryKey: ['programs', id], queryFn: () => getProgram({ data: { id } }) })

export const programHistoryQuery = (id: string) =>
  queryOptions({ queryKey: ['programs', id, 'history'], queryFn: () => getProgramHistory({ data: { id } }) })

export const programFormOptionsQuery = queryOptions({
  queryKey: ['program-form-options'],
  queryFn: () => getProgramFormOptions(),
})
