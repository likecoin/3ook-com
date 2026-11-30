import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { FetchError } from 'ofetch'
import { fetchUserRegisterCheck } from '~~/shared/utils/api'
import { API_MAX_RETRIES } from '~~/shared/utils/fetch-retry'

const { mockFetch } = vi.hoisted(() => ({ mockFetch: vi.fn<typeof fetch>() }))

// Keep the real ofetch retry logic and stub only the transport underneath it.
mockNuxtImport('$fetch', async () => {
  const { createFetch } = await import('ofetch')
  return createFetch({ fetch: (...args) => mockFetch(...args) })
})

function createJSONResponse(status: number, body?: unknown) {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

async function runRegisterCheck() {
  const promise = fetchUserRegisterCheck({ walletAddress: '0xwallet', email: 'a@b.c' })
  // Attach the handler before flushing the backoff timers to avoid an unhandled rejection.
  const settled = promise.then(
    value => ({ value, error: undefined }),
    (error: unknown) => ({ value: undefined, error }),
  )
  await vi.runAllTimersAsync()
  return settled
}

describe('fetchUserRegisterCheck', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    mockFetch.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('retries a dropped connection and resolves once the API answers', async () => {
    mockFetch
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(createJSONResponse(200))

    const { error } = await runRegisterCheck()

    expect(error).toBeUndefined()
    expect(mockFetch).toHaveBeenCalledTimes(2)
  })

  it('gives up after the retry budget when the network stays down', async () => {
    mockFetch.mockRejectedValue(new TypeError('Failed to fetch'))

    const { error } = await runRegisterCheck()

    expect(error).toBeInstanceOf(FetchError)
    expect((error as FetchError).response).toBeUndefined()
    expect(mockFetch).toHaveBeenCalledTimes(API_MAX_RETRIES + 1)
  })

  it.each([
    ['TimeoutError'],
    // iOS 15.1 drops the abort reason, so the timeout surfaces as a plain abort.
    ['AbortError'],
  ])('retries an attempt that times out with %s', async (name) => {
    mockFetch
      .mockRejectedValueOnce(new DOMException('Request timed out', name))
      .mockResolvedValueOnce(createJSONResponse(200))

    const { error } = await runRegisterCheck()

    expect(error).toBeUndefined()
    expect(mockFetch).toHaveBeenCalledTimes(2)
  })

  it.each([
    [400, { error: 'EMAIL_ALREADY_USED' }],
    [409, { error: 'CONFLICT' }],
    [429, undefined],
    [500, undefined],
  ])('does not retry a %i response', async (status, body) => {
    mockFetch.mockResolvedValue(createJSONResponse(status, body))

    const { error } = await runRegisterCheck()

    expect(error).toBeInstanceOf(FetchError)
    expect((error as FetchError).statusCode).toBe(status)
    expect((error as FetchError).data).toEqual(body)
    expect(mockFetch).toHaveBeenCalledTimes(1)
  })
})
