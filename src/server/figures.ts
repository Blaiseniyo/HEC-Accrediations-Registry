import { createServerFn } from '@tanstack/react-start'
import { sql } from 'drizzle-orm'
import { db } from '@/db'
import { institution, program } from '@/db/schema'
import { todayIso } from '@/lib/dates'
import { programStatusSql } from '@/lib/review'

export type RegistryFigures = { institutions: number; programs: number; overdue: number }

/** Headline figures for the public sign-in page: aggregate counts only, no record details. */
export const getRegistryFigures = createServerFn({ method: 'GET' }).handler(async (): Promise<RegistryFigures> => {
  const status = programStatusSql(program, todayIso())
  const [row] = await db
    .select({
      institutions: sql<number>`(select count(*)::int from ${institution} where ${institution.deletedAt} is null)`,
      programs: sql<number>`count(*)::int`,
      overdue: sql<number>`(count(*) filter (where ${status} = 'overdue'))::int`,
    })
    .from(program)
    .innerJoin(institution, sql`${institution.id} = ${program.institutionId} and ${institution.deletedAt} is null`)
    .where(sql`${program.deletedAt} is null`)
  return row ?? { institutions: 0, programs: 0, overdue: 0 }
})
