import { db } from '@/db'
import { qualificationLevel } from '@/db/schema'

/** Rwanda Qualifications Framework levels used by the registry (PRD §4). Default durations are assumptions. */
export const levels = [
  { level: 6, name: 'Advanced Diploma', defaultDurationYears: 2 },
  { level: 7, name: 'Ordinary Degree', defaultDurationYears: 3 },
  { level: 8, name: "Bachelor's (Honours)", defaultDurationYears: 4 },
  { level: 9, name: "Master's", defaultDurationYears: 2 },
  { level: 10, name: 'PhD', defaultDurationYears: 3 },
] as const

export type Level = (typeof levels)[number]['level']

/** Inserts missing levels; existing rows keep any durations HEC has changed. */
export async function seedLevels(): Promise<void> {
  await db
    .insert(qualificationLevel)
    .values([...levels])
    .onConflictDoNothing()
}
