import { type BetterAuthOptions, betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { APIError, createAuthMiddleware, getIP, isAPIError } from 'better-auth/api'
import { tanstackStartCookies } from 'better-auth/tanstack-start'
import { db } from '@/db'
import * as schema from '@/db/schema'
import { env } from '@/env'
import { checkAttempt, recordSuccess, UNKNOWN_IP } from '@/lib/sign-in-limit'
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@/lib/validation/users'

const HOUR = 60 * 60
const SESSION_HOURS = 8 // without "Keep me signed in"
const REMEMBERED_SESSION_DAYS = 30
const SIGN_IN_PATH = '/sign-in/email'

const options = {
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, { provider: 'pg', schema }),

  emailAndPassword: {
    enabled: true,
    disableSignUp: true, // only administrators create users (PRD §6)
    minPasswordLength: PASSWORD_MIN_LENGTH,
    maxPasswordLength: PASSWORD_MAX_LENGTH,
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
    // X-Forwarded-For can be written by the client. Only trust X-Real-IP, which the reverse
    // proxy must overwrite with the connecting address (see README, Deployment).
    ipAddress: { ipAddressHeaders: ['x-real-ip'] },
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
      const { email, ip } = signInSource(ctx)
      const minutes = await checkAttempt(email, ip)
      if (minutes > 0) {
        throw new APIError('TOO_MANY_REQUESTS', {
          message: `Too many failed sign-in attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
        })
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== SIGN_IN_PATH) return
      // Every attempt was counted in the before hook; only a successful one is forgiven.
      if (isAPIError(ctx.context.returned)) return
      const { email, ip } = signInSource(ctx)
      await recordSuccess(email, ip)
    }),
  },

  plugins: [tanstackStartCookies()], // must stay last: it writes Better Auth's cookies onto the response
} satisfies BetterAuthOptions

function signInSource(ctx: { body?: unknown; request?: Request; headers?: Headers }) {
  const email = (ctx.body as { email?: unknown } | undefined)?.email
  const source = ctx.request ?? ctx.headers
  const ip = (source && getIP(source, options)) || UNKNOWN_IP
  return { email: typeof email === 'string' ? email : '', ip }
}

export const auth = betterAuth(options)
export type AuthSession = typeof auth.$Infer.Session
