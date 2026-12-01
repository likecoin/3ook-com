import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { createPinia, setActivePinia } from 'pinia'
import { useQueryCache } from '@pinia/colada'

import {
  getBookstoreInfoByNFTClassIdFromCache,
  setBookstoreInfo,
  setBookstorePendingReview,
} from '~/composables/use-nft-book-metadata'
import { useBookstoreStore } from '~/stores/bookstore'

const { mockFetchAll, mockFetchListings, mockPrefetch } = vi.hoisted(() => ({
  mockFetchAll: vi.fn(),
  mockFetchListings: vi.fn(),
  mockPrefetch: vi.fn(),
}))

mockNuxtImport('fetchAllNFTClassesByOwnerWalletAddress', () => mockFetchAll)
mockNuxtImport('fetchAllBookstoreListingsByOwnerWalletAddress', () => mockFetchListings)
mockNuxtImport('prefetchBookstoreInfo', () => mockPrefetch)

const WALLET = '0x089519f336825608EaBbdb2d81138E8A0d1613F2'
const PAGE_SIZE = 100

// Chain order is oldest-published first, so the sort must reverse it.
function makeCatalogue(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    address: `0xbook${String(index).padStart(3, '0')}`,
    name: `Book ${index}`,
    metadata: { datePublished: new Date(Date.UTC(2000, 0, 1 + index)).toISOString() },
  }))
}

function makeListing(classId: string, datePublished?: string) {
  return { classId, name: `Listing ${classId}`, productImageUrl: `https://files/${classId}`, datePublished }
}

function makeClass(address: string, datePublished?: string) {
  return { address, name: `Class ${address}`, metadata: { image: `ar://${address}`, datePublished } }
}

function getExpectedClassIds(count: number) {
  return Array.from({ length: count }, (_, index) => `0xbook${String(count - 1 - index).padStart(3, '0')}`)
}

describe('owner_wallet search local pagination', () => {
  let store: ReturnType<typeof useBookstoreStore>

  function getState() {
    return store.bookstoreSearchResultsByQueryMap[`owner_wallet:${WALLET}`]
  }

  beforeEach(() => {
    setActivePinia(createPinia())
    store = useBookstoreStore()
    mockFetchAll.mockReset()
    mockFetchListings.mockReset()
    mockPrefetch.mockReset()
  })

  it('pages the sorted catalogue out locally, newest publication first', async () => {
    mockFetchAll.mockResolvedValue(makeCatalogue(250))

    await store.fetchSearchResults('owner_wallet', WALLET, { isRefresh: true })
    expect(getState()?.items).toHaveLength(PAGE_SIZE)
    expect(getState()?.nextKey).toBe('100')

    await store.fetchSearchResults('owner_wallet', WALLET)
    expect(getState()?.nextKey).toBe('200')

    await store.fetchSearchResults('owner_wallet', WALLET)
    expect(getState()?.nextKey).toBeUndefined()

    expect(getState()?.items.map(item => item.classId)).toEqual(getExpectedClassIds(250))
    // The indexer is walked once; later pages come from the held list.
    expect(mockFetchAll).toHaveBeenCalledTimes(1)
    // Each page only waits on bookstore info for its own rows.
    expect(mockPrefetch.mock.calls.map(([, classIds]) => classIds.length)).toEqual([100, 100, 50])
  })

  it('refetches and restarts from the first page on refresh', async () => {
    mockFetchAll.mockResolvedValue(makeCatalogue(150))
    await store.fetchSearchResults('owner_wallet', WALLET, { isRefresh: true })
    await store.fetchSearchResults('owner_wallet', WALLET)
    expect(getState()?.items).toHaveLength(150)

    mockFetchAll.mockResolvedValue(makeCatalogue(120))
    await store.fetchSearchResults('owner_wallet', WALLET, { isRefresh: true })

    expect(mockFetchAll).toHaveBeenCalledTimes(2)
    expect(getState()?.items.map(item => item.classId)).toEqual(getExpectedClassIds(120).slice(0, PAGE_SIZE))
    expect(getState()?.nextKey).toBe('100')
  })

  it('lists what the wallet owns on chain, without the bookstore API', async () => {
    mockFetchAll.mockResolvedValue([makeClass('0xOLD', '2024-01-01'), makeClass('0xnew', '2025-01-01')])

    await store.fetchSearchResults('owner_wallet', WALLET, { isRefresh: true })

    expect(getState()?.items.map(item => item.classId)).toEqual(['0xnew', '0xold'])
    expect(mockFetchListings).not.toHaveBeenCalled()
  })

  describe('publisher_wallet', () => {
    function getPublisherState() {
      return store.bookstoreSearchResultsByQueryMap[`publisher_wallet:${WALLET}`]
    }

    it('lists the bookstore API books, newest publication first, without the indexer', async () => {
      mockFetchListings.mockResolvedValue([
        makeListing('0xundated'),
        makeListing('0xOLD', '2024-01-01'),
        makeListing('0xnew', '2025-01-01'),
      ])

      await store.fetchSearchResults('publisher_wallet', WALLET, { isRefresh: true })

      expect(getPublisherState()?.items).toMatchObject([
        { classId: '0xnew', title: 'Listing 0xnew', imageUrl: 'https://files/0xnew' },
        { classId: '0xold', title: 'Listing 0xOLD' },
        { classId: '0xundated' },
      ])
      expect(mockFetchAll).not.toHaveBeenCalled()
    })

    it('keeps its listing apart from the owner_wallet one', async () => {
      mockFetchListings.mockResolvedValue([makeListing('0xlisted')])
      mockFetchAll.mockResolvedValue([makeClass('0xonchain')])

      await store.fetchSearchResults('publisher_wallet', WALLET, { isRefresh: true })
      await store.fetchSearchResults('owner_wallet', WALLET, { isRefresh: true })

      expect(getPublisherState()?.items.map(item => item.classId)).toEqual(['0xlisted'])
      expect(getState()?.items.map(item => item.classId)).toEqual(['0xonchain'])
    })

    it('seeds book info from the listings, keeping what is already cached', async () => {
      const queryCache = useQueryCache()
      const cached = makeListing('0xcached-book', '2020-01-01') as unknown as BookstoreInfo
      setBookstoreInfo(queryCache, '0xcached-book', cached)
      setBookstoreInfo(queryCache, '0xnewly-listed', null)
      setBookstoreInfo(queryCache, '0xpending-review', null)
      setBookstorePendingReview(queryCache, '0xpending-review', true)
      mockFetchListings.mockResolvedValue([
        makeListing('0xseeded-book'),
        makeListing('0xcached-book'),
        makeListing('0xnewly-listed'),
        makeListing('0xpending-review'),
      ])

      await store.fetchSearchResults('publisher_wallet', WALLET, { isRefresh: true })

      expect(getBookstoreInfoByNFTClassIdFromCache(queryCache, '0xseeded-book')).toMatchObject({ name: 'Listing 0xseeded-book' })
      expect(getBookstoreInfoByNFTClassIdFromCache(queryCache, '0xcached-book')).toEqual(cached)
      expect(getBookstoreInfoByNFTClassIdFromCache(queryCache, '0xnewly-listed')).toBeTruthy()
      expect(getBookstoreInfoByNFTClassIdFromCache(queryCache, '0xpending-review')).toBeNull()
    })

    it('queries the API with a timestamp rounded to the minute', async () => {
      mockFetchListings.mockResolvedValue([])
      await store.fetchSearchResults('publisher_wallet', WALLET, { isRefresh: true })

      const [wallet, { ts }] = mockFetchListings.mock.calls[0]!
      expect(wallet).toBe(WALLET)
      expect(ts % 60).toBe(0)
    })

    it('rejects when the API fails, without falling back to the indexer', async () => {
      mockFetchListings.mockRejectedValue(new Error('API down'))

      await expect(store.fetchSearchResults('publisher_wallet', WALLET, { isRefresh: true })).rejects.toThrow('API down')
      expect(getPublisherState()?.isFetching).toBe(false)
      expect(mockFetchAll).not.toHaveBeenCalled()
    })
  })
})
