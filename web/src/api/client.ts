import createClient, { type Middleware } from 'openapi-fetch'
import type { components, operations, paths } from '@/api/schema'

// Fetch sends gzip as bytes. The client supplies the account header for every feature.
type ClientRequests<T> = {
  [K in keyof T]: K extends 'parameters'
    ? Omit<T[K], 'header'>
    : K extends 'application/gzip'
      ? ArrayBuffer
      : ClientRequests<T[K]>
}

export const gzipBody = (body: ArrayBuffer) => ({
  body,
  headers: { 'Content-Type': 'application/gzip' },
  bodySerializer: (bytes: ArrayBuffer) => bytes,
})

// Same origin everywhere (Vite proxy in dev, Vercel rewrite in prod); absolute so Node's fetch parses it in tests.
// Default to JSON even without a body (the login-CSRF guard).
export const api = createClient<ClientRequests<paths>>({
  baseUrl: window.location.origin,
  headers: { 'Content-Type': 'application/json' },
})

// Bind to the committed screen, even if a background session read has already updated the cache.
export function identifyAccount(id: components['schemas']['Session']['id']) {
  const account: Middleware = {
    onRequest({ request }) {
      request.headers.set('X-Account-Id', String(id))
    },
  }
  api.use(account)
  return () => {
    api.eject(account)
  }
}

export const accountChanged = 'account-changed'

type Problem = components['schemas']['Problem']

// The JSON body an operation takes, by its operationId.
export type RequestBody<Op extends keyof operations> = NonNullable<
  operations[Op]['requestBody']
>['content'] extends { 'application/json': infer Body }
  ? Body
  : never

// A failed API call, so callers can branch on the status (401 → sign in, 429 → wait) and map field errors.
export class ApiError extends Error {
  readonly status: number
  readonly problem: Problem | undefined
  readonly retryAfterSeconds: number | undefined

  constructor(status: number, problem?: Problem, retryAfterSeconds?: number) {
    super(`API request failed with ${String(status)}`)
    this.name = 'ApiError'
    this.status = status
    this.problem = problem
    this.retryAfterSeconds = retryAfterSeconds
  }
}

// The refusals callers name; status numbers stay in this file.
export const status = {
  badRequest: 400,
  unauthorized: 401,
  notFound: 404,
  conflict: 409,
  tooLarge: 413,
  unsupportedMediaType: 415,
  unprocessable: 422,
  tooManyRequests: 429,
} as const

// Every call goes through here: its data, or an ApiError with the problem. Keyed on `ok`, since a 204 has no data.
export async function call<T>(
  request: Promise<{ data?: T; error?: Problem; response: Response }>,
): Promise<T> {
  const { data, error, response } = await request
  if (response.status === status.conflict && error?.type === accountChanged)
    window.dispatchEvent(new Event(accountChanged))
  if (!response.ok)
    throw new ApiError(response.status, error, retryAfterSeconds(response))
  return data as T
}

// Positive whole seconds only; no header, an HTTP date or anything else leaves the wait unknown.
function retryAfterSeconds(response: Response) {
  const seconds = Number(response.headers.get('Retry-After'))
  return Number.isInteger(seconds) && seconds > 0 ? seconds : undefined
}

export const isUnauthorized = (error: unknown) =>
  error instanceof ApiError && error.status === status.unauthorized

export const isNotFound = (error: unknown): error is ApiError =>
  error instanceof ApiError && error.status === status.notFound

// A tag the save named is gone or not yours: a 404 of its own type, not the record being saved.
export const isTagNotFound = (error: unknown) =>
  isNotFound(error) && error.problem?.type === 'tag-not-found'

// A tag group the save named is gone or not yours (a split by group).
export const isTagGroupNotFound = (error: unknown) =>
  isNotFound(error) && error.problem?.type === 'tag-group-not-found'

export const isRateLimited = (error: unknown): error is ApiError =>
  error instanceof ApiError && error.status === status.tooManyRequests

// A refusal the page answers itself (a state card, a notice): it carries no field errors.
export const isOwnedRefusal = (error: unknown, owns: readonly number[]) =>
  error instanceof ApiError &&
  owns.includes(error.status) &&
  !error.problem?.errors

// No answer, or a server error: nothing the user typed is wrong.
export const isUnreachable = (error: unknown) =>
  !(error instanceof ApiError) || error.status >= 500
