import { queryOptions } from '@tanstack/react-query'
import { listUsers } from '@/server/users'

export const usersQuery = queryOptions({ queryKey: ['users'], queryFn: () => listUsers() })
