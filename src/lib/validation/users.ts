import { z } from 'zod'
import { APP_PAGES, type AppPage, USER_ROLES } from '@/lib/roles'

export const PASSWORD_MIN_LENGTH = 10
export const PASSWORD_MAX_LENGTH = 128

const right = z.object({ view: z.boolean(), edit: z.boolean() })
const accessSchema = z.object(
  Object.fromEntries(APP_PAGES.map((page) => [page, right])) as Record<AppPage, typeof right>,
)

const nameSchema = z.string().trim().min(1, 'Enter the full name').max(120, 'Use at most 120 characters')

/** The add-user form. The email domain comes from ALLOWED_EMAIL_DOMAIN on the server. */
export function newUserSchema(allowedDomain: string) {
  return z.object({
    name: nameSchema,
    email: z
      .string()
      .trim()
      .toLowerCase()
      .min(1, 'Enter the work email')
      .pipe(z.email('Enter a valid email address'))
      .refine((email) => email.endsWith(`@${allowedDomain}`), `Use a work email ending in @${allowedDomain}`),
    role: z.enum(USER_ROLES),
    access: accessSchema,
  })
}
export type NewUserInput = z.infer<ReturnType<typeof newUserSchema>>

/** Editing keeps the email: it is the sign-in identity. */
export const updateUserSchema = z.object({
  id: z.uuid(),
  name: nameSchema,
  role: z.enum(USER_ROLES),
  access: accessSchema,
})
export type UpdateUserInput = z.infer<typeof updateUserSchema>

export const userIdSchema = z.object({ id: z.uuid() })
export const userStatusSchema = z.object({ id: z.uuid(), status: z.enum(['active', 'disabled']) })

export const passwordTokenSchema = z.object({ token: z.string().min(20).max(100) })

export const setPasswordFormSchema = z
  .object({
    password: z
      .string()
      .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters`)
      .max(PASSWORD_MAX_LENGTH, `Use at most ${PASSWORD_MAX_LENGTH} characters`),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: 'The passwords do not match', path: ['confirm'] })

export const setPasswordSchema = passwordTokenSchema.extend({
  password: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH),
})
