import { boolean, index, integer, snakeCase, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { userRole, userStatus } from './enums'

// Tables used by Better Auth (src/lib/auth.ts). Column keys follow Better Auth's field names;
// snakeCase.table maps them to snake_case columns.

const timestamps = {
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
}

export const user = snakeCase.table('user', {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  image: text(),
  role: userRole().notNull().default('viewer'),
  status: userStatus().notNull().default('active'),
  ...timestamps,
})

export const session = snakeCase.table(
  'session',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    token: text().notNull().unique(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    ipAddress: text(),
    userAgent: text(),
    ...timestamps,
  },
  (t) => [index().on(t.userId)],
)

export const account = snakeCase.table(
  'account',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accountId: text().notNull(),
    providerId: text().notNull(),
    password: text(),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp({ withTimezone: true }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true }),
    scope: text(),
    ...timestamps,
  },
  (t) => [index().on(t.userId)],
)

export const verification = snakeCase.table(
  'verification',
  {
    id: uuid().primaryKey().defaultRandom(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    ...timestamps,
  },
  (t) => [index().on(t.identifier)],
)

/** Sign-in attempts per email + IP and per email, for the rate limit (src/lib/sign-in-limit.ts). */
export const signInAttempt = snakeCase.table('sign_in_attempt', {
  key: text().primaryKey(),
  failures: integer().notNull(),
  windowStart: timestamp({ withTimezone: true }).notNull(),
})

/** Email + IP pairs that have signed in successfully; exempt from the per-email limit. */
export const trustedSignIn = snakeCase.table('trusted_sign_in', {
  key: text().primaryKey(),
  lastSuccessAt: timestamp({ withTimezone: true }).notNull(),
})
