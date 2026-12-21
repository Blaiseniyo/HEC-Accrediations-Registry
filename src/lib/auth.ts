import { type BetterAuthOptions, betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { APIError, createAuthMiddleware, getIP, isAPIError } from 'better-auth/api'
import { tanstackStartCookies } from 'better-auth/tanstack-start'
import { db } from '@/db'
import * as schema from '@/db/schema'
import { env } from '@/env'
import { attemptKey, clearFailures, minutesUntilAllowed, recordFailure } from '@/lib/sign-in-limit'

const HOUR = 60 * 60
const SESSION_HOURS = 8 // without "Keep me signed in"
const REMEMBERED_SESSION_DAYS = 30
const SIGN_IN_PATH = '/sign-in/email'

export const PASSWORD_MIN_LENGTH = 10

const options = {
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, { provider: 'pg', schema }),

  emailAndPassword: {
    enabled: true,
    disableSignUp: true, // only administrators create users (PRD §6)
    minPasswordLength: PASSWORD_MIN_LENGTH,
    maxPasswordLength: 128,
  },
  // Endpoints this app does not use. Profile changes and password resets go through admins.
  disabledPaths: ['/sign-up/email', '/update-user', '/delete-user', '/change-email', '/request-password-reset'],

  user: {
    additionalFields: {
      // input: false stops users from setting these through Better Auth's endpoints.
      role: { type: 'string', required: false, defaultValue: 'viewer', input: false },
      status: { type: 'string', required: false, defaultValue: 'active', input: false },
    },
  },

  session: {
    expiresIn: REMEMBERED_SESSION_DAYS * 24 * HOUR,
    // Remembered sessions slide forward once a day; 8-hour sessions end before that matters.
    updateAge: 24 * HOUR,
  },

  advanced: {
    database: { generateId: 'uuid' },
    ipAddress: { ipAddressHeaders: ['x-forwarded-for', 'x-real-ip'] },
  },

  databaseHooks: {
    session: {
      create: {
        before: async (session, ctx) => {
          const owner = await db.query.user.findFirst({ where: { id: session.userId }, columns: { status: true } })
          if (owner?.status !== 'active') {
            // The password was already verified here, so saying why does not leak anything.
            throw new APIError('FORBIDDEN', { message: 'Your account is disabled. Contact the ICT unit.' })
          }
          const remember = (ctx?.body as { rememberMe?: boolean } | undefined)?.rememberMe !== false
          if (remember) return
          return { data: { ...session, expiresAt: new Date(Date.now() + SESSION_HOURS * HOUR * 1000) } }
        },
      },
    },
  },

  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== SIGN_IN_PATH) return
      const minutes = await minutesUntilAllowed(signInKey(ctx))
      if (minutes > 0) {
        throw new APIError('TOO_MANY_REQUESTS', {
          message: `Too many failed sign-in attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
        })
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== SIGN_IN_PATH) return
      const returned = ctx.context.returned
      const key = signInKey(ctx)
      if (!isAPIError(returned)) await clearFailures(key)
      else if (returned.status === 'UNAUTHORIZED') await recordFailure(key)
    }),
  },

  plugins: [tanstackStartCookies()], // must stay last: it writes Better Auth's cookies onto the response
} satisfies BetterAuthOptions

function signInKey(ctx: { body?: unknown; request?: Request; headers?: Headers }): string {
  const email = (ctx.body as { email?: unknown } | undefined)?.email
  const source = ctx.request ?? ctx.headers
  const ip = (source && getIP(source, options)) || 'unknown'
  return attemptKey(typeof email === 'string' ? email : '', ip)
}

export const auth = betterAuth(options)
export type AuthSession = typeof auth.$Infer.Session
