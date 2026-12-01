import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { createPinia, setActivePinia } from 'pinia'

import { useBookstoreStore } from '~/stores/bookstore'

const { mockFetchAll, mockFetchListings, mockPrefetch } = vi.hoisted(() => ({
  mockFetchAll: vi.fn(),
  mockFetchListings: vi.fn(),
  mockPrefetch: vi.fn(),
}))

mockNuxtImport('fetchAllNFTClassesByOwnerWalletAddress', () => mockFetchAll)
mockNuxtImport('fetchLatestBookstoreListingsByOwnerWalletAddress', () => mockFetchListings)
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
    mockFetchListings.mockReset().mockResolvedValue([])
    mockPrefetch.mockReset()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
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

  describe('merging the bookstore API with the indexer', () => {
    function getClassIds() {
      return getState()?.items.map(item => item.classId)
    }

    it('lists books found on either source, deduped by normalized class id', async () => {
      mockFetchListings.mockResolvedValue([makeListing('0xNEW', '2026-12-01'), makeListing('0xboth', '2025-01-01')])
      mockFetchAll.mockResolvedValue([makeClass('0xBOTH', '2025-01-01'), makeClass('0xunlisted', '2024-01-01')])

      await store.fetchSearchResults('owner_wallet', WALLET, { isRefresh: true })

      expect(getState()?.items).toMatchObject([
        { classId: '0xnew', title: 'Listing 0xNEW', imageUrl: 'https://files/0xNEW' },
        { classId: '0xboth', title: 'Class 0xBOTH', imageUrl: 'ar://0xBOTH' },
        { classId: '0xunlisted', title: 'Class 0xunlisted' },
      ])
      expect(getState()?.isPartial).toBe(false)
    })

    it('sorts both sources together, undated last and new books ahead of ties', async () => {
      mockFetchListings.mockResolvedValue([
        makeListing('0xnew-undated'),
        makeListing('0xnew-mid', '2025-01-01'),
        makeListing('0xindexed-mid', '2025-01-01'),
      ])
      mockFetchAll.mockResolvedValue([
        makeClass('0xindexed-undated'),
        makeClass('0xindexed-old', '2020-01-01'),
        makeClass('0xindexed-mid', '2025-01-01'),
        makeClass('0xindexed-late', '2026-01-01'),
      ])

      await store.fetchSearchResults('owner_wallet', WALLET, { isRefresh: true })

      expect(getClassIds()).toEqual([
        '0xindexed-late',
        '0xnew-mid',
        '0xindexed-mid',
        '0xindexed-old',
        '0xnew-undated',
        '0xindexed-undated',
      ])
    })

    it('queries the API with a timestamp rounded to the minute', async () => {
      mockFetchAll.mockResolvedValue([])
      await store.fetchSearchResults('owner_wallet', WALLET, { isRefresh: true })

      const [wallet, { ts }] = mockFetchListings.mock.calls[0]!
      expect(wallet).toBe(WALLET)
      expect(ts % 60).toBe(0)
    })

    it('lists the indexer catalogue as partial when the API fails', async () => {
      mockFetchListings.mockRejectedValue(new Error('API down'))
      mockFetchAll.mockResolvedValue([makeClass('0xindexed', '2024-01-01')])

      await store.fetchSearchResults('owner_wallet', WALLET, { isRefresh: true })

      expect(getClassIds()).toEqual(['0xindexed'])
      expect(getState()?.isPartial).toBe(true)
    })

    it('lists the API books as partial when the indexer fails, until a refresh completes them', async () => {
      mockFetchListings.mockResolvedValue([makeListing('0xnew', '2026-12-01')])
      mockFetchAll.mockRejectedValue(new Error('Indexer down'))
      await store.fetchSearchResults('owner_wallet', WALLET, { isRefresh: true })
      expect(getClassIds()).toEqual(['0xnew'])
      expect(store.getBookstoreSearchResultsByQuery(`owner_wallet:${WALLET}`).isPartial).toBe(true)

      mockFetchAll.mockResolvedValue([makeClass('0xindexed', '2024-01-01')])
      await store.fetchSearchResults('owner_wallet', WALLET, { isRefresh: true })
      expect(getClassIds()).toEqual(['0xnew', '0xindexed'])
      expect(getState()?.isPartial).toBe(false)
    })

    it('rejects when both sources fail', async () => {
      mockFetchListings.mockRejectedValue(new Error('API down'))
      mockFetchAll.mockRejectedValue(new Error('Indexer down'))

      await expect(store.fetchSearchResults('owner_wallet', WALLET, { isRefresh: true })).rejects.toThrow('Indexer down')
      expect(getState()?.isFetching).toBe(false)
    })

    it('keeps a partial listing visible, and partial, while a retry runs and if it fails', async () => {
      mockFetchListings.mockRejectedValue(new Error('API down'))
      mockFetchAll.mockResolvedValue(makeCatalogue(150))
      await store.fetchSearchResults('owner_wallet', WALLET, { isRefresh: true })

      mockFetchAll.mockRejectedValue(new Error('Indexer down'))
      const retry = store.fetchSearchResults('owner_wallet', WALLET, { isRefresh: true })
      expect(getState()?.isFetching).toBe(true)
      expect(getClassIds()).toHaveLength(PAGE_SIZE)

      await expect(retry).rejects.toThrow('Indexer down')
      expect(getState()?.isPartial).toBe(true)

      await store.fetchSearchResults('owner_wallet', WALLET)
      expect(getClassIds()).toEqual(getExpectedClassIds(150))
    })

    it('rejects when the indexer fails and the API has no books to show', async () => {
      mockFetchAll.mockRejectedValue(new Error('Indexer down'))

      await expect(store.fetchSearchResults('owner_wallet', WALLET, { isRefresh: true })).rejects.toThrow('Indexer down')
    })
  })
})
