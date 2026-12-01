import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'

import { fetchAllBookstoreListingsByOwnerWalletAddress } from '~~/shared/utils/api'

const { mockFetch } = vi.hoisted(() => ({
  mockFetch: vi.fn(),
}))

// The real client over a fake network, so the query it sends is under test too.
mockNuxtImport('$fetch', async () => {
  const { createFetch } = await import('ofetch')
  return createFetch({ fetch: mockFetch })
})

const WALLET = '0x089519f336825608EaBbdb2d81138E8A0d1613F2'
const TS = 1796112000

function makeResponse(body: unknown) {
  return new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } })
}

function getQueries() {
  return mockFetch.mock.calls.map(([url]) => Object.fromEntries(new URLSearchParams(String(url).split('?')[1])))
}

describe('fetchAllBookstoreListingsByOwnerWalletAddress', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('walks every page by its cursor', async () => {
    mockFetch
      .mockResolvedValueOnce(makeResponse({ list: [{ classId: '0xa' }], nextKey: 300 }))
      .mockResolvedValueOnce(makeResponse({ list: [], nextKey: 200 }))
      .mockResolvedValueOnce(makeResponse({ list: [{ classId: '0xb' }], nextKey: null }))

    const listings = await fetchAllBookstoreListingsByOwnerWalletAddress(WALLET, { ts: TS })

    expect(listings).toEqual([{ classId: '0xa' }, { classId: '0xb' }])
    expect(getQueries().map(query => query.key)).toEqual([undefined, '300', '200'])
  })

  it('stops on a cursor that cycles', async () => {
    mockFetch.mockImplementation(async () => makeResponse({ list: [{ classId: '0xa' }], nextKey: 300 }))

    await fetchAllBookstoreListingsByOwnerWalletAddress(WALLET, { ts: TS })

    expect(mockFetch).toHaveBeenCalledTimes(2)
  })

  it('asks for unlisted books of the checksummed wallet, without a token', async () => {
    mockFetch.mockImplementation(async () => makeResponse({ list: [], nextKey: null }))

    await fetchAllBookstoreListingsByOwnerWalletAddress(WALLET.toLowerCase(), { ts: TS })

    const [url, options] = mockFetch.mock.calls[0]!
    expect(String(url).split('?')[0]).toMatch(/\/likernft\/book\/store\/list$/)
    expect(getQueries()).toEqual([{ wallet: WALLET, unlisted: '1', limit: '100', ts: `${TS}` }])
    expect(new Headers(options?.headers).has('authorization')).toBe(false)
  })
})
