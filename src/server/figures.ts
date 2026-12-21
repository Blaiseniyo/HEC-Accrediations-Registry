import { createServerFn } from '@tanstack/react-start'

export type RegistryFigures = { institutions: number; programs: number; overdue: number }

/**
 * Headline figures for the public sign-in page. They are aggregate counts only.
 * Institutions and programs arrive in feat/03; until then the registry is empty.
 */
export const getRegistryFigures = createServerFn({ method: 'GET' }).handler(
  async (): Promise<RegistryFigures> => ({ institutions: 0, programs: 0, overdue: 0 }),
)
