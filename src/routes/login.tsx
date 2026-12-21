import { useForm } from '@tanstack/react-form'
import { createFileRoute, redirect, useNavigate, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { z } from 'zod'
import { FieldError } from '@/components/form/field-error'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { authClient } from '@/lib/auth-client'
import { safeRedirect, signInSchema } from '@/lib/validation/auth'
import { getRegistryFigures } from '@/server/figures'
import { getCurrentUser } from '@/server/session'

export const Route = createFileRoute('/login')({
  validateSearch: z.object({ redirect: z.string().optional() }),
  beforeLoad: async ({ search }) => {
    if (await getCurrentUser()) throw redirect({ href: safeRedirect(search.redirect) })
  },
  loader: () => getRegistryFigures(),
  head: () => ({ meta: [{ title: 'Sign in · Accreditation Registry' }] }),
  component: SignInPage,
})

function SignInPage() {
  const figures = Route.useLoaderData()
  return (
    <main className="flex min-h-screen flex-wrap bg-white">
      <section className="flex flex-[1_1_560px] flex-col justify-between gap-12 bg-primary px-8 py-14 text-white sm:px-16">
        <div className="flex items-center gap-3">
          <div className="flex rounded-[10px] bg-white px-2 py-1.5">
            <img src="/hec-logo.png" alt="HEC" className="h-8 w-auto" />
          </div>
          <div className="font-semibold text-[15px]">Higher Education Council</div>
        </div>
        <div className="max-w-[520px]">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1.5 font-medium text-small">
            <span aria-hidden="true" className="size-2 rounded-full bg-brand-yellow" />
            Accreditation Registry
          </div>
          <h1 className="mt-5 mb-4 font-semibold text-[44px] leading-[1.12] tracking-[-0.02em]">
            Every accredited institution and program, in one place.
          </h1>
          <p className="m-0 text-[#d6ecf1] text-[17px] leading-relaxed">
            A single record of institutional accreditation, program approvals and revision dates for Rwanda's higher
            learning institutions.
          </p>
        </div>
        <dl className="m-0 flex flex-wrap gap-10">
          <Figure value={figures.institutions} label="Accredited institutions" />
          <Figure value={figures.programs} label="Accredited programs" />
          <Figure value={figures.overdue} label="Revisions overdue" highlight />
        </dl>
      </section>

      <section className="flex flex-[1_1_480px] items-center justify-center bg-background px-8 py-14">
        <div className="w-full max-w-[400px] rounded-[14px] border bg-card p-9 shadow-[0_1px_3px_rgba(15,23,42,.06)]">
          <img
            src="/hec-logo-full.png"
            alt="Higher Education Council, Quality Education, Our Aim"
            className="mx-auto mb-6 block h-[88px] w-auto"
          />
          <h2 className="m-0 text-center font-semibold text-[22px] tracking-[-0.01em]">Sign in</h2>
          <p className="mt-1.5 mb-7 text-center text-muted-foreground text-sm">Use your HEC staff account</p>
          <SignInForm />
          <p className="mt-6 mb-0 text-center text-muted-foreground text-xs leading-normal">
            Access is limited to authorised HEC staff.
            <br />
            Need an account? Contact the ICT unit.
          </p>
        </div>
      </section>
    </main>
  )
}

function Figure({ value, label, highlight }: { value: number; label: string; highlight?: boolean }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-[#d6ecf1] text-small">{label}</dt>
      <dd className={highlight ? 'm-0 font-semibold text-[28px] text-brand-yellow' : 'm-0 font-semibold text-[28px]'}>
        {value}
      </dd>
    </div>
  )
}

function SignInForm() {
  const router = useRouter()
  const navigate = useNavigate()
  const { redirect: redirectTo } = Route.useSearch()
  const [formError, setFormError] = useState<string>()
  const [showForgotHelp, setShowForgotHelp] = useState(false)

  const form = useForm({
    defaultValues: { email: '', password: '', rememberMe: false },
    validators: { onSubmit: signInSchema, onBlur: signInSchema },
    onSubmit: async ({ value }) => {
      setFormError(undefined)
      const input = signInSchema.parse(value)
      const { error } = await authClient.signIn.email(input)
      if (error) {
        // One generic message for unknown email and wrong password, so accounts cannot be probed.
        setFormError(error.status === 401 ? 'Email or password is incorrect.' : (error.message ?? 'Sign in failed.'))
        return
      }
      await router.invalidate()
      await navigate({ href: safeRedirect(redirectTo), replace: true })
    },
  })

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
      className="flex flex-col gap-[18px]"
    >
      <form.Field name="email">
        {(field) => (
          <div>
            <Label htmlFor="email" className="mb-1.5">
              Email
            </Label>
            <Input
              id="email"
              type="email"
              autoComplete="username"
              placeholder="name@hec.gov.rw"
              className="h-10"
              value={field.state.value}
              onChange={(e) => field.handleChange(e.target.value)}
              onBlur={field.handleBlur}
              aria-invalid={field.state.meta.errors.length > 0}
              aria-describedby="email-error"
            />
            <FieldError id="email-error" errors={field.state.meta.errors} />
          </div>
        )}
      </form.Field>

      <form.Field name="password">
        {(field) => (
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <Label htmlFor="password">Password</Label>
              <button
                type="button"
                className="cursor-pointer text-primary text-small hover:text-primary-hover"
                aria-expanded={showForgotHelp}
                aria-controls="forgot-help"
                onClick={() => setShowForgotHelp((open) => !open)}
              >
                Forgot password?
              </button>
            </div>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              className="h-10"
              value={field.state.value}
              onChange={(e) => field.handleChange(e.target.value)}
              onBlur={field.handleBlur}
              aria-invalid={field.state.meta.errors.length > 0}
              aria-describedby="password-error forgot-help"
            />
            <FieldError id="password-error" errors={field.state.meta.errors} />
            {showForgotHelp && (
              <p id="forgot-help" className="mt-1.5 text-muted-foreground text-small">
                Contact the ICT unit to reset your password.
              </p>
            )}
          </div>
        )}
      </form.Field>

      <form.Field name="rememberMe">
        {(field) => (
          <div className="flex items-center gap-2">
            <Checkbox
              id="rememberMe"
              checked={field.state.value}
              onCheckedChange={(checked) => field.handleChange(checked === true)}
            />
            <Label htmlFor="rememberMe" className="font-normal text-[#334155]">
              Keep me signed in
            </Label>
          </div>
        )}
      </form.Field>

      {formError && (
        <p role="alert" className="m-0 rounded-lg bg-destructive-soft px-3 py-2 text-destructive text-small">
          {formError}
        </p>
      )}

      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(isSubmitting) => (
          <Button type="submit" disabled={isSubmitting} className="h-11 rounded-lg font-semibold text-[15px]">
            {isSubmitting ? 'Signing in…' : 'Sign in'}
          </Button>
        )}
      </form.Subscribe>
    </form>
  )
}
