import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'

import { fetchLatestBookstoreListingsByOwnerWalletAddress } from '~~/shared/utils/api'

const { mockFetch } = vi.hoisted(() => ({
  mockFetch: vi.fn(),
}))

// The real client over a fake network, so its retry and timeout policy is under test too.
mockNuxtImport('$fetch', async () => {
  const { createFetch } = await import('ofetch')
  return createFetch({ fetch: mockFetch })
})

const WALLET = '0x089519f336825608EaBbdb2d81138E8A0d1613F2'
const TS = 1796112000

function makeResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

describe('fetchLatestBookstoreListingsByOwnerWalletAddress', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('requests only the first page, even with more to come', async () => {
    mockFetch.mockImplementation(async () => makeResponse({ list: [{ classId: '0xa' }], nextKey: 300 }))

    const listings = await fetchLatestBookstoreListingsByOwnerWalletAddress(WALLET, { ts: TS })

    expect(listings).toEqual([{ classId: '0xa' }])
    expect(mockFetch).toHaveBeenCalledTimes(1)
  })

  it('queries a lowercase wallet in its checksummed form, without a token', async () => {
    mockFetch.mockImplementation(async () => makeResponse({ list: [], nextKey: null }))

    await fetchLatestBookstoreListingsByOwnerWalletAddress(WALLET.toLowerCase(), { ts: TS })

    const [url, options] = mockFetch.mock.calls[0]!
    const [path, search] = String(url).split('?')
    expect(path).toMatch(/\/likernft\/book\/store\/list$/)
    expect(Object.fromEntries(new URLSearchParams(search))).toEqual({ wallet: WALLET, limit: '100', ts: `${TS}` })
    expect(new Headers(options?.headers).has('authorization')).toBe(false)
  })

  it('rejects on a server error without retrying', async () => {
    mockFetch.mockImplementation(async () => makeResponse({}, 503))

    await expect(fetchLatestBookstoreListingsByOwnerWalletAddress(WALLET)).rejects.toThrow('503')
    expect(mockFetch).toHaveBeenCalledTimes(1)
  })

  it('gives up on a hung request after five seconds without retrying', async () => {
    vi.useFakeTimers()
    mockFetch.mockImplementation((_, options) => new Promise((_, reject) => {
      options.signal.addEventListener('abort', () => reject(options.signal.reason))
    }))

    let isSettled = false
    const result = fetchLatestBookstoreListingsByOwnerWalletAddress(WALLET)
      .catch((error: Error) => error)
      .finally(() => { isSettled = true })
    await vi.advanceTimersByTimeAsync(4_999)
    expect(isSettled).toBe(false)

    await vi.advanceTimersByTimeAsync(1)
    expect(await result).toBeInstanceOf(Error)
    expect(mockFetch).toHaveBeenCalledTimes(1)
  })
})
