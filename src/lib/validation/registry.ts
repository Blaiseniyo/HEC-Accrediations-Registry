import { z } from 'zod'

export const recordIdSchema = z.object({ id: z.uuid() })
