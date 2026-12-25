import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { createPinia, setActivePinia } from 'pinia'

import { useBookstoreStore } from '~/stores/bookstore'

const { mockFetchByYear, mockPrefetch } = vi.hoisted(() => ({
  mockFetchByYear: vi.fn(),
  mockPrefetch: vi.fn(),
}))

mockNuxtImport('fetchBookstoreCMSPublicationsByYear', () => mockFetchByYear)
mockNuxtImport('prefetchBookstoreInfo', () => mockPrefetch)

function makePage(classIds: string[], offset?: string) {
  return {
    records: classIds.map(classId => ({ id: classId, classId, title: `Book ${classId}`, imageUrl: 'https://example.com/cover.jpg', isDRMFree: false })),
    offset,
  }
}

describe('publication year search results', () => {
  let store: ReturnType<typeof useBookstoreStore>

  function getClassIds(queryKey: string) {
    return store.bookstoreSearchResultsByQueryMap[queryKey]?.items.map(item => item.classId)
  }

  beforeEach(() => {
    setActivePinia(createPinia())
    store = useBookstoreStore()
    mockFetchByYear.mockReset()
    mockPrefetch.mockReset()
  })

  it('keeps the listing order and pages on its cursor', async () => {
    mockFetchByYear
      .mockResolvedValueOnce(makePage(['0xb', '0xa'], '2023-07-01_0xa'))
      .mockResolvedValueOnce(makePage(['0xc']))

    await store.fetchSearchResults('year', '2023', { isRefresh: true })
    await store.fetchSearchResults('year', '2023')

    expect(mockFetchByYear).toHaveBeenNthCalledWith(1, '2023', expect.objectContaining({ offset: undefined, isLibrary: false }))
    expect(mockFetchByYear).toHaveBeenNthCalledWith(2, '2023', expect.objectContaining({ offset: '2023-07-01_0xa' }))
    expect(getClassIds('year:2023')).toEqual(['0xb', '0xa', '0xc'])
  })

  it('keeps the cursor of an empty page so paging can continue', async () => {
    mockFetchByYear
      .mockResolvedValueOnce(makePage([], '2023-12-01_0x1'))
      .mockResolvedValueOnce(makePage(['0xa']))

    await store.fetchSearchResults('year', '2023')
    expect(store.getBookstoreSearchResultsByQuery('year:2023')).toMatchObject({
      items: [],
      hasFetchedItems: true,
      nextItemsKey: '2023-12-01_0x1',
    })

    await store.fetchSearchResults('year', '2023')
    expect(mockFetchByYear).toHaveBeenNthCalledWith(2, '2023', expect.objectContaining({ offset: '2023-12-01_0x1' }))
    expect(getClassIds('year:2023')).toEqual(['0xa'])
  })

  it('keeps library results apart from the store', async () => {
    mockFetchByYear.mockResolvedValueOnce(makePage(['0xa']))

    await store.fetchSearchResults('year', '2023', { isLibrary: true })

    expect(mockFetchByYear).toHaveBeenCalledWith('2023', expect.objectContaining({ isLibrary: true }))
    expect(getClassIds('library:year:2023')).toEqual(['0xa'])
    expect(getClassIds('year:2023')).toBeUndefined()
  })
})
