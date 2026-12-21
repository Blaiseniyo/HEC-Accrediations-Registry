import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start'

// Reject cross-site writes (server functions, auth endpoints).
const csrf = createCsrfMiddleware({
  filter: ({ request }) => request.method !== 'GET' && request.method !== 'HEAD',
})

// Pages hold official records: never let a browser or proxy cache them, so the Back button
// cannot show data after sign-out. Static assets are served elsewhere and stay cacheable.
const noStore = createMiddleware({ type: 'request' }).server(async ({ next }) => {
  const result = await next()
  result.response.headers.set('Cache-Control', 'no-store')
  return result
})

export const startInstance = createStart(() => ({
  requestMiddleware: [csrf, noStore],
}))
