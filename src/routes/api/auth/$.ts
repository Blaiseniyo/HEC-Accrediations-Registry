import { createFileRoute } from '@tanstack/react-router'
import { auth } from '@/lib/auth'

// Better Auth's endpoints: /api/auth/sign-in/email, /api/auth/sign-out, /api/auth/get-session…
export const Route = createFileRoute('/api/auth/$')({
  server: {
    handlers: {
      GET: ({ request }) => auth.handler(request),
      POST: ({ request }) => auth.handler(request),
    },
  },
})
