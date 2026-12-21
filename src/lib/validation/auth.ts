import { z } from 'zod'

export const signInSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, 'Enter your email').pipe(z.email('Enter a valid email address')),
  password: z.string().min(1, 'Enter your password'),
  rememberMe: z.boolean(),
})
export type SignInInput = z.infer<typeof signInSchema>

/** Only same-site paths are allowed as a post-sign-in destination (prevents open redirects). */
export function safeRedirect(target: unknown): string {
  return typeof target === 'string' && target.startsWith('/') && !target.startsWith('//') && !target.startsWith('/\\')
    ? target
    : '/'
}
