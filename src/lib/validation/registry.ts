import { z } from 'zod'

export const recordIdSchema = z.object({ id: z.uuid() })

/** For route loaders: a malformed id in the address is a 404, not a server error. */
export const isUuid = (value: string) => recordIdSchema.shape.id.safeParse(value).success
