import { FetchError } from 'ofetch'

export function getErrorMessage(error: unknown) {
  if (error instanceof FetchError) {
    if (typeof error.data === 'string') {
      return error.data
    }
    if (error.data?.message) {
      return error.data.message
    }
  }
  if (error instanceof Error) {
    return error.message
  }
  if (typeof error === 'string') {
    return error
  }
  return ''
}

export function getErrorStatusCode(error: unknown) {
  if (error instanceof FetchError) {
    return error.statusCode
  }
  // e.g. errors created by createError() carry their own statusCode
  if (error instanceof Error && 'statusCode' in error && typeof error.statusCode === 'number') {
    return error.statusCode
  }
  return undefined
}

// A low-cardinality grouping key for analytics, unlike the free-form message.
// viem/wagmi and Magic SDK errors carry `code`; HTTP failures carry a statusCode.
// Falls back to the error class name so every error still groups into something.
export function getErrorCode(error: unknown) {
  if (
    error instanceof Error && 'code' in error
    && (typeof error.code === 'number' || typeof error.code === 'string')
  ) {
    return error.code
  }
  const statusCode = getErrorStatusCode(error)
  if (statusCode !== undefined) {
    return statusCode
  }
  if (error instanceof Error) {
    return error.name
  }
  return undefined
}

// GA4 silently truncates event parameter values beyond 100 characters.
const MAX_ERROR_EVENT_MESSAGE_LENGTH = 100

// Never log a raw `message` to analytics: viem appends its metaMessages to it, and
// those embed the full RPC request body — on the login path that carries the user's
// wallet and signed email. `shortMessage` is the first line, before any of that.
export function getErrorEventMessage(error: unknown) {
  const message = error instanceof Error && 'shortMessage' in error && typeof error.shortMessage === 'string'
    ? error.shortMessage
    : getErrorMessage(error)
  return message.slice(0, MAX_ERROR_EVENT_MESSAGE_LENGTH)
}

export function getErrorStack(error: unknown) {
  if (error instanceof Error && error.stack) {
    return error.stack
  }
  return undefined
}

export function parseErrorData<T>(error: unknown, key: string): T | undefined {
  if (error instanceof Error && 'data' in error && error.data && typeof error.data === 'object') {
    const data = error.data as Record<string, unknown>
    if (key in data) {
      return data[key] as T
    }
  }
  return undefined
}

// A hung request, as opposed to a superseded one. Both are abort errors, so
// callers that report failures need to tell them apart.
export function getIsTimeoutError(error: unknown): boolean {
  const isTimeoutLike = (e: unknown): boolean => {
    if (typeof DOMException !== 'undefined' && e instanceof DOMException) return e.name === 'TimeoutError'
    return e instanceof Error && e.name === 'TimeoutError'
  }
  if (isTimeoutLike(error)) return true
  return error instanceof Error && isTimeoutLike((error as { cause?: unknown }).cause)
}

// A navigation/timeout-cancelled fetch surfaces as an `AbortError`/`TimeoutError`
// DOMException, which ofetch rewraps in a `<no response>` FetchError under
// `cause`. Benign (superseded, not failed), so callers can skip the error modal.
export function getIsAbortError(error: unknown): boolean {
  const isAbortName = (name?: string) => name === 'AbortError' || name === 'TimeoutError'
  // DOMException is not an Error subclass, and may be absent in some SSR/test
  // runtimes, so guard the global before the instanceof check.
  const isAbortLike = (e: unknown): boolean => {
    if (typeof DOMException !== 'undefined' && e instanceof DOMException) return isAbortName(e.name)
    return e instanceof Error && isAbortName(e.name)
  }
  if (isAbortLike(error)) return true
  if (error instanceof Error) {
    if (isAbortLike((error as { cause?: unknown }).cause)) return true
    if (/\baborted\b/i.test(error.message)) return true
  }
  return false
}

// Cancelled from outside, e.g. WebKit dropping in-flight loads on page exit or suspension.
// Nothing failed, unlike a timeout, so it isn't worth reporting.
export function getIsCancelledFetchError(error: unknown): boolean {
  return getIsAbortError(error) && !getIsTimeoutError(error)
}

export function getIsChunkErrorMessage(message: string) {
  return CHUNK_ERROR_PATTERNS.some(pattern => message.includes(pattern))
}

// `Load failed` is WebKit's bare fetch rejection and `Failed to fetch` is
// Chromium's; Nuxt's own FetchError says `<no response>`. Chromium's chunk
// errors share that wording, so the chunk check rules them out first.
export function getIsNetworkErrorMessage(message: string) {
  return (
    !getIsChunkErrorMessage(message)
    && /no response|network error|connection failed|timeout|load failed|failed to fetch/i.test(message)
  )
}

function getErrorChain(error: unknown) {
  const chain: Error[] = []
  let current = error
  while (current instanceof Error && !chain.includes(current)) {
    chain.push(current)
    current = current.cause
  }
  return chain
}

// viem keeps the HTTP status in `status` and the RPC or revert code in `code`.
// A DOMException's `code` is only a legacy constant, so it proves no response.
// A SyntaxError means a body arrived but failed to parse; its message quotes that body.
function getHasResponse(error: Error) {
  return (
    error instanceof SyntaxError
    || getErrorStatusCode(error) !== undefined
    || ('status' in error && typeof error.status === 'number')
    || ('code' in error && typeof error.code === 'number' && !(error instanceof DOMException))
  )
}

// viem buries the fetch rejection under several causes, so check the whole chain.
// Any sign of a response wins, since a revert reason can itself say "timeout".
export function getIsNoResponseError(error: unknown) {
  const chain = getErrorChain(error)
  if (chain.some(getHasResponse)) return false
  return chain.some(e => (
    getIsTimeoutError(e)
    || getIsNetworkErrorMessage(e.message)
    // Firefox's bare fetch rejection
    || e.message.startsWith('NetworkError when attempting to fetch')
  ))
}

// Sentry and PostHog capture console.error as an exception. A dropped connection
// is the reader's network, not a bug, so console.warn keeps it as a breadcrumb.
export function logRequestError(message: string, error: unknown) {
  const log = getIsNoResponseError(error) ? console.warn : console.error
  log(message, error)
}

export function getErrorURL(error: unknown) {
  if (error instanceof FetchError) {
    return error.response?.url
  }
  return parseErrorData<string>(error, 'url')
}

export function parseError(error: unknown) {
  const message = getErrorMessage(error)
  const statusCode = getErrorStatusCode(error)
  const url = getErrorURL(error)
  return {
    message,
    statusCode,
    url,
  }
}
