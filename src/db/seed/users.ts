import { db } from '@/db'
import { account, pagePermission, user } from '@/db/schema'
import { auth } from '@/lib/auth'
import { APP_PAGES, type AppPage, type PageAccess, roleTemplates, type UserRole } from '@/lib/roles'

type SeedUser = { name: string; email: string; password: string; role: UserRole; access: PageAccess }

/** Creates the user with a password and page access, unless that email already exists. */
export async function seedUser(input: SeedUser): Promise<'created' | 'exists'> {
  const email = input.email.trim().toLowerCase()
  if (await db.query.user.findFirst({ where: { email }, columns: { id: true } })) return 'exists'

  const passwordHash = await (await auth.$context).password.hash(input.password)
  await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(user)
      .values({ name: input.name, email, role: input.role, emailVerified: true })
      .returning({ id: user.id })
    if (!created) throw new Error(`Could not create ${email}`)
    await tx
      .insert(account)
      .values({ userId: created.id, accountId: created.id, providerId: 'credential', password: passwordHash })
    await tx.insert(pagePermission).values(
      APP_PAGES.map((page) => ({
        userId: created.id,
        page,
        canView: input.access[page].view,
        canEdit: input.access[page].edit,
      })),
    )
  })
  return 'created'
}

function accessFor(rights: Partial<Record<AppPage, 'view' | 'edit'>>): PageAccess {
  return Object.fromEntries(
    APP_PAGES.map((page) => [page, { view: rights[page] !== undefined, edit: rights[page] === 'edit' }]),
  ) as PageAccess
}

export const adminAccess = roleTemplates.admin

/** Development test users matching the Users & access design (PRD §8). */
export const testUsers: Omit<SeedUser, 'password'>[] = [
  {
    name: 'Accreditation officer',
    email: 'officer@hec.gov.rw',
    role: 'editor',
    access: accessFor({ overview: 'view', institutions: 'edit', programs: 'edit' }),
  },
  {
    name: 'Data entry clerk',
    email: 'clerk@hec.gov.rw',
    role: 'editor',
    access: accessFor({ import: 'edit', programs: 'edit' }),
  },
  {
    name: 'Executive leadership',
    email: 'leadership@hec.gov.rw',
    role: 'viewer',
    access: accessFor({ overview: 'view', institutions: 'view' }),
  },
]
