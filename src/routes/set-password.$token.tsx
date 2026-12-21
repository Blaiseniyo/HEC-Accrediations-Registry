import { useForm } from '@tanstack/react-form'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { FieldError } from '@/components/form/field-error'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PASSWORD_MIN_LENGTH, setPasswordFormSchema } from '@/lib/validation/users'
import { getPasswordLink, setPassword } from '@/server/password'

export const Route = createFileRoute('/set-password/$token')({
  loader: ({ params }) => getPasswordLink({ data: { token: params.token } }).catch(() => null),
  head: () => ({
    meta: [{ title: 'Set your password · Accreditation Registry' }, { name: 'referrer', content: 'no-referrer' }],
  }),
  component: SetPasswordPage,
})

function SetPasswordPage() {
  const info = Route.useLoaderData()
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 py-14">
      <div className="w-full max-w-[400px] rounded-[14px] border bg-card p-9 shadow-[0_1px_3px_rgba(15,23,42,.06)]">
        <img
          src="/hec-logo-full.png"
          alt="Higher Education Council, Quality Education, Our Aim"
          className="mx-auto mb-6 block h-[88px] w-auto"
        />
        {info ? (
          <>
            <h1 className="m-0 text-center font-semibold text-[22px] tracking-[-0.01em]">
              {info.isInvite ? 'Set your password' : 'Choose a new password'}
            </h1>
            <p className="mt-1.5 mb-7 text-center text-muted-foreground text-sm">
              {info.name} · {info.email}
            </p>
            <SetPasswordForm />
          </>
        ) : (
          <div className="text-center">
            <h1 className="m-0 font-semibold text-[22px] tracking-[-0.01em]">This link no longer works</h1>
            <p className="mt-2 mb-6 text-muted-foreground text-sm">
              It has expired or was already used. Ask an administrator for a new link.
            </p>
            <Button asChild variant="outline">
              <Link to="/login">Go to sign in</Link>
            </Button>
          </div>
        )}
      </div>
    </main>
  )
}

function SetPasswordForm() {
  const { token } = Route.useParams()
  const navigate = useNavigate()
  const [failed, setFailed] = useState(false)

  const form = useForm({
    defaultValues: { password: '', confirm: '' },
    validators: { onSubmit: setPasswordFormSchema },
    onSubmit: async ({ value }) => {
      const result = await setPassword({ data: { token, password: value.password } }).catch(() => ({ ok: false }))
      if (!result.ok) return setFailed(true)
      toast.success('Password set. Sign in with your new password.')
      await navigate({ to: '/login', replace: true })
    },
  })

  return (
    <form
      noValidate
      className="flex flex-col gap-[18px]"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.Field name="password">
        {(field) => (
          <div>
            <Label htmlFor="password" className="mb-1.5">
              New password
            </Label>
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              className="h-10"
              value={field.state.value}
              onChange={(e) => field.handleChange(e.target.value)}
              onBlur={field.handleBlur}
              aria-invalid={field.state.meta.errors.length > 0}
              aria-describedby="password-hint password-error"
            />
            <p id="password-hint" className="mt-1.5 mb-0 text-muted-foreground text-xs">
              At least {PASSWORD_MIN_LENGTH} characters.
            </p>
            <FieldError id="password-error" errors={field.state.meta.errors} />
          </div>
        )}
      </form.Field>
      <form.Field name="confirm">
        {(field) => (
          <div>
            <Label htmlFor="confirm" className="mb-1.5">
              Confirm password
            </Label>
            <Input
              id="confirm"
              type="password"
              autoComplete="new-password"
              className="h-10"
              value={field.state.value}
              onChange={(e) => field.handleChange(e.target.value)}
              onBlur={field.handleBlur}
              aria-invalid={field.state.meta.errors.length > 0}
              aria-describedby="confirm-error"
            />
            <FieldError id="confirm-error" errors={field.state.meta.errors} />
          </div>
        )}
      </form.Field>
      {failed && (
        <p role="alert" className="m-0 rounded-lg bg-destructive-soft px-3 py-2 text-destructive text-small">
          This link has expired or was already used. Ask an administrator for a new one.
        </p>
      )}
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(isSubmitting) => (
          <Button type="submit" disabled={isSubmitting} className="h-11 rounded-lg font-semibold text-[15px]">
            {isSubmitting ? 'Saving…' : 'Set password'}
          </Button>
        )}
      </form.Subscribe>
    </form>
  )
}
