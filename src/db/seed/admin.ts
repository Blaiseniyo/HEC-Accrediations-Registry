import { auth } from '@/lib/auth'

/** Creates the first administrator from env if no user has that email yet. */
export async function seedAdmin(email: string, password: string): Promise<'created' | 'exists'> {
  const ctx = await auth.$context
  const normalised = email.trim().toLowerCase()
  if (await ctx.internalAdapter.findUserByEmail(normalised)) return 'exists'

  const user = await ctx.internalAdapter.createUser(
    {
      email: normalised,
      name: 'System Administrator',
      emailVerified: true,
      role: 'admin',
      status: 'active',
    },
    { method: 'admin' },
  )
  await ctx.internalAdapter.linkAccount({
    userId: user.id,
    providerId: 'credential', // Better Auth's id for email + password accounts
    accountId: user.id,
    password: await ctx.password.hash(password),
  })
  return 'created'
}
