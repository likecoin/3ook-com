import { FetchError } from 'ofetch'
import { describe, expect, it } from 'vitest'
import { getIsCancelledFetchError } from '~/utils/error'

function createNoResponseFetchError(cause: unknown) {
  const message = cause instanceof Error ? cause.message : String(cause)
  return new FetchError(`[GET] "/api/store/tags": <no response> ${message}`, { cause })
}

describe('getIsCancelledFetchError', () => {
  it('matches a fetch WebKit cancelled with an AbortError', () => {
    const error = createNoResponseFetchError(new DOMException('Fetch is aborted', 'AbortError'))
    expect(getIsCancelledFetchError(error)).toBe(true)
  })

  it('does not match a fetch that timed out', () => {
    const error = createNoResponseFetchError(new DOMException('Request timed out', 'TimeoutError'))
    expect(getIsCancelledFetchError(error)).toBe(false)
  })

  it('does not match a network failure', () => {
    const error = createNoResponseFetchError(new TypeError('Load failed'))
    expect(getIsCancelledFetchError(error)).toBe(false)
  })

  it('does not match an HTTP error response', () => {
    const error = Object.assign(new FetchError('[GET] "/api/store/tags": 500 Internal Server Error'), { statusCode: 500 })
    expect(getIsCancelledFetchError(error)).toBe(false)
  })
})
