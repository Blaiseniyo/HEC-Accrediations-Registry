import { z } from 'zod'

export const signInSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, 'Enter your email').pipe(z.email('Enter a valid email address')),
  password: z.string().min(1, 'Enter your password'),
  rememberMe: z.boolean(),
})
export type SignInInput = z.infer<typeof signInSchema>

const PLACEHOLDER_ORIGIN = 'http://registry.invalid'

/**
 * Only same-site paths are allowed as a post-sign-in destination (prevents open redirects).
 * The target is parsed the way a browser would (which, for example, drops tabs and newlines,
 * so "/\t/evil.example" means "//evil.example"), and must stay on our origin.
 */
export function safeRedirect(target: unknown): string {
  if (typeof target !== 'string' || !target.startsWith('/')) return '/'
  try {
    const url = new URL(target, PLACEHOLDER_ORIGIN)
    const path = `${url.pathname}${url.search}${url.hash}`
    // Dot segments can collapse into "//host" (e.g. "/.//evil.example"), which a browser reads as another site.
    const sameSite = url.origin === PLACEHOLDER_ORIGIN && !path.startsWith('//') && !path.startsWith('/\\')
    return sameSite ? path : '/'
  } catch {
    return '/'
  }
}
