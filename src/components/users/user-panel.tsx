import { useForm } from '@tanstack/react-form'
import { useQueryClient } from '@tanstack/react-query'
import { UserPlus } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
import { FieldError } from '@/components/form/field-error'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { CurrentUser } from '@/lib/access'
import {
  APP_PAGES,
  type AppPage,
  isWithin,
  limitAccess,
  normaliseAccess,
  type PageAccess,
  pageLabels,
  roleLabels,
  roleTemplates,
  USER_ROLES,
  type UserRole,
  VIEW_ONLY_PAGES,
} from '@/lib/roles'
import { newUserSchema } from '@/lib/validation/users'
import {
  createPasswordLink,
  createUser,
  setUserStatus,
  type UserActionResult,
  type UserRow,
  updateUser,
} from '@/server/users'
import type { PasswordLink } from './password-link-dialog'
import { usersQuery } from './users-query'

type Props = {
  /** The user being edited, or undefined to add a new one. */
  editing?: UserRow
  currentUser: CurrentUser
  allowedDomain: string
  onDone: () => void
  onLink: (link: PasswordLink) => void
}

type FormValues = { name: string; email: string; role: UserRole; access: PageAccess }

export function UserPanel({ editing, currentUser, allowedDomain, onDone, onLink }: Props) {
  const queryClient = useQueryClient()
  const [refusal, setRefusal] = useState<{ field?: 'email' | 'name'; message: string }>()

  const isSelf = editing?.id === currentUser.id
  const isAdminActor = currentUser.role === 'admin'
  // The server enforces the same rules; this only explains them up front.
  const lockedReason = isSelf
    ? 'This is your account. Another administrator has to change your role or access.'
    : editing?.role === 'admin' && !isAdminActor
      ? 'Only an administrator can manage administrators.'
      : editing && !isAdminActor && !isWithin(editing.access, currentUser.access)
        ? 'You can only manage people whose access you have yourself.'
        : undefined

  // The email cannot change once a user exists, so it is not re-checked when editing.
  // Non-administrators can only grant what they have, so their templates are trimmed to that.
  const templateFor = (role: UserRole) =>
    isAdminActor ? roleTemplates[role] : limitAccess(roleTemplates[role], currentUser.access)

  const schema: z.ZodType<FormValues, FormValues> = editing
    ? newUserSchema(allowedDomain).extend({ email: z.string() })
    : newUserSchema(allowedDomain)
  const form = useForm({
    defaultValues: {
      name: editing?.name ?? '',
      email: editing?.email ?? '',
      role: editing?.role ?? 'editor',
      access: editing?.access ?? templateFor('editor'),
    } as FormValues,
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => {
      setRefusal(undefined)
      if (editing) {
        const { name, role, access } = value
        const result = await run(() => updateUser({ data: { id: editing.id, name, role, access } }))
        if (!result) return
        if (!result.ok) return setRefusal(result)
        await queryClient.invalidateQueries({ queryKey: usersQuery.queryKey })
        toast.success('Changes saved')
        onDone()
      } else {
        const input = newUserSchema(allowedDomain).parse(value)
        const result = await run(() => createUser({ data: input }))
        if (!result) return
        if (!result.ok) return setRefusal(result)
        await queryClient.invalidateQueries({ queryKey: usersQuery.queryKey })
        onLink({ name: input.name, email: input.email, link: result.link, isInvite: true })
        form.reset()
      }
    },
  })

  /** Calls a server function; unexpected failures (lost session, no right, outage) become a toast. */
  async function run<T>(call: () => Promise<UserActionResult<T>>): Promise<UserActionResult<T> | undefined> {
    try {
      return await call()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Something went wrong. Try again.')
      return undefined
    }
  }

  return (
    <section className="flex min-w-0 flex-[2_1_360px] flex-col gap-4 rounded-xl border bg-card p-[22px]">
      <div>
        <h2 className="m-0 font-semibold text-base">{editing ? `Edit ${editing.name}` : 'Add a user'}</h2>
        <p className="m-0 mt-0.5 text-muted-foreground text-small">
          {editing ? editing.email : 'They get a link to set their password.'}
        </p>
      </div>

      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          void form.handleSubmit()
        }}
      >
        <fieldset disabled={lockedReason !== undefined} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
          <form.Field name="name">
            {(field) => (
              <div>
                <Label htmlFor="user-name" className="mb-1.5">
                  Full name <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="user-name"
                  placeholder="Staff member's name"
                  className="h-10"
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur}
                  aria-invalid={field.state.meta.errors.length > 0 || refusal?.field === 'name'}
                  aria-describedby="user-name-error"
                />
                <FieldError
                  id="user-name-error"
                  errors={refusal?.field === 'name' ? [refusal.message] : field.state.meta.errors}
                />
              </div>
            )}
          </form.Field>

          {!editing && (
            <form.Field name="email">
              {(field) => (
                <div>
                  <Label htmlFor="user-email" className="mb-1.5">
                    Work email <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="user-email"
                    type="email"
                    placeholder={`name@${allowedDomain}`}
                    className="h-10"
                    value={field.state.value}
                    onChange={(e) => {
                      field.handleChange(e.target.value)
                      if (refusal?.field === 'email') setRefusal(undefined)
                    }}
                    onBlur={field.handleBlur}
                    aria-invalid={field.state.meta.errors.length > 0 || refusal?.field === 'email'}
                    aria-describedby="user-email-error"
                  />
                  <FieldError
                    id="user-email-error"
                    errors={refusal?.field === 'email' ? [refusal.message] : field.state.meta.errors}
                  />
                </div>
              )}
            </form.Field>
          )}

          <form.Field name="role">
            {(field) => (
              <div>
                <Label htmlFor="user-role" className="mb-1.5">
                  Role
                </Label>
                <Select
                  value={field.state.value}
                  onValueChange={(role: UserRole) => {
                    field.handleChange(role)
                    form.setFieldValue('access', templateFor(role)) // a role is a starting template
                  }}
                >
                  <SelectTrigger id="user-role" className="h-10 w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {USER_ROLES.filter((role) => role !== 'admin' || isAdminActor).map((role) => (
                      <SelectItem key={role} value={role}>
                        {roleLabels[role]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="mt-1.5 mb-0 text-muted-foreground text-xs leading-snug">
                  Viewer: read only · Editor: add and edit records · Administrator: everything, including users
                </p>
              </div>
            )}
          </form.Field>

          <form.Subscribe selector={(state) => state.values.role}>
            {(role) => (
              <form.Field name="access">
                {(field) => (
                  <AccessGrid
                    access={field.state.value}
                    locked={role === 'admin'}
                    limit={isAdminActor ? undefined : currentUser.access}
                    onChange={(access) => field.handleChange(access)}
                  />
                )}
              </form.Field>
            )}
          </form.Subscribe>
        </fieldset>

        {(lockedReason ?? (refusal && !refusal.field ? refusal.message : undefined)) && (
          <p role="alert" className="m-0 rounded-lg bg-neutral-soft px-3 py-2 text-neutral text-small">
            {lockedReason ?? refusal?.message}
          </p>
        )}

        <div className="flex justify-end gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              form.reset()
              setRefusal(undefined)
              onDone()
            }}
          >
            Cancel
          </Button>
          {!lockedReason && (
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(isSubmitting) => (
                <Button type="submit" disabled={isSubmitting}>
                  {!editing && <UserPlus aria-hidden="true" />}
                  {editing ? 'Save changes' : 'Add user'}
                </Button>
              )}
            </form.Subscribe>
          )}
        </div>
      </form>

      {editing && !isSelf && !lockedReason && (
        <AccountActions user={editing} canReset={isAdminActor} run={run} onLink={onLink} onChanged={onDone} />
      )}
    </section>
  )
}

function AccessGrid({
  access,
  locked,
  limit,
  onChange,
}: {
  access: PageAccess
  locked: boolean
  /** For non-administrators: they can only grant access they have themselves. */
  limit?: PageAccess
  onChange: (access: PageAccess) => void
}) {
  function toggle(page: AppPage, level: 'view' | 'edit', checked: boolean) {
    const next = structuredClone(access)
    next[page][level] = checked
    if (level === 'view' && !checked) next[page].edit = false // no edit without view
    onChange(normaliseAccess(next))
  }

  return (
    <div>
      <div className="mb-2 font-medium text-sm">Page access</div>
      <div className="overflow-hidden rounded-[10px] border">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col" className="w-[60%]">
                Page
              </th>
              <th scope="col" className="w-[20%] text-center!">
                View
              </th>
              <th scope="col" className="w-[20%] text-center!">
                Edit
              </th>
            </tr>
          </thead>
          <tbody>
            {APP_PAGES.map((page) => (
              <tr key={page}>
                <th scope="row" className="font-medium!">
                  {pageLabels[page]}
                </th>
                <td className="text-center">
                  <Checkbox
                    aria-label={`View ${pageLabels[page]}`}
                    checked={access[page].view}
                    disabled={locked || (limit && !limit[page].view)}
                    onCheckedChange={(checked) => toggle(page, 'view', checked === true)}
                  />
                </td>
                <td className="text-center">
                  {VIEW_ONLY_PAGES.includes(page) ? (
                    <>
                      <span aria-hidden="true" className="text-muted-foreground">
                        —
                      </span>
                      <span className="sr-only">Not editable</span>
                    </>
                  ) : (
                    <Checkbox
                      aria-label={`Edit ${pageLabels[page]}`}
                      checked={access[page].edit}
                      disabled={locked || (limit && !limit[page].edit)}
                      onCheckedChange={(checked) => toggle(page, 'edit', checked === true)}
                    />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {locked && <p className="mt-1.5 mb-0 text-muted-foreground text-xs">Administrators always have every page.</p>}
    </div>
  )
}

function AccountActions({
  user,
  canReset,
  run,
  onLink,
  onChanged,
}: {
  user: UserRow
  /** Resetting an existing password is for administrators only. */
  canReset: boolean
  run: <T>(call: () => Promise<UserActionResult<T>>) => Promise<UserActionResult<T> | undefined>
  onLink: (link: PasswordLink) => void
  onChanged: () => void
}) {
  const queryClient = useQueryClient()
  const [confirmDisable, setConfirmDisable] = useState(false)
  const [busy, setBusy] = useState(false)

  async function changeStatus(status: 'active' | 'disabled') {
    setBusy(true)
    const result = await run(() => setUserStatus({ data: { id: user.id, status } }))
    setBusy(false)
    setConfirmDisable(false)
    if (!result) return
    if (!result.ok) return void toast.error(result.message)
    await queryClient.invalidateQueries({ queryKey: usersQuery.queryKey })
    toast.success(status === 'disabled' ? `${user.name} is disabled and signed out` : `${user.name} is enabled`)
    onChanged()
  }

  async function sendLink() {
    setBusy(true)
    const result = await run(() => createPasswordLink({ data: { id: user.id } }))
    setBusy(false)
    if (!result) return
    if (!result.ok) return void toast.error(result.message)
    onLink({ name: user.name, email: user.email, link: result.link, isInvite: user.invited })
  }

  return (
    <div className="flex flex-col gap-3 border-t pt-4">
      <div className="font-medium text-sm">Account</div>
      <div className="flex flex-wrap gap-2.5">
        {user.status === 'active' && (user.invited || canReset) && (
          <Button type="button" variant="outline" disabled={busy} onClick={() => void sendLink()}>
            {user.invited ? 'Resend invite' : 'Reset password'}
          </Button>
        )}
        {user.status === 'active' ? (
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            className="text-destructive hover:text-destructive"
            onClick={() => setConfirmDisable(true)}
          >
            Disable user
          </Button>
        ) : (
          <Button type="button" variant="outline" disabled={busy} onClick={() => void changeStatus('active')}>
            Enable user
          </Button>
        )}
      </div>

      <AlertDialog open={confirmDisable} onOpenChange={setConfirmDisable}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disable {user.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              They are signed out at once and cannot sign in until an administrator enables them again. Their records
              and history are kept.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              variant="destructive"
              onClick={(e) => {
                e.preventDefault()
                void changeStatus('disabled')
              }}
            >
              Disable user
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
