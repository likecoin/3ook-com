import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'

const { mockFetch, mockPrefetch } = vi.hoisted(() => ({
  mockFetch: vi.fn(),
  mockPrefetch: vi.fn(),
}))

mockNuxtImport('useUserSession', () => () => ({ loggedIn: ref(true), user: ref(null), session: ref({}), ready: ref(true), fetch: vi.fn() }))
mockNuxtImport('fetchBookstoreForYouProducts', () => mockFetch)
mockNuxtImport('prefetchRecommendedBookstoreInfo', () => mockPrefetch)

beforeEach(() => {
  mockPrefetch.mockReset()
  mockFetch.mockReset().mockResolvedValue({
    records: ['0xlisted', '0xrejected', '0xhidden', '0xunresolved'].map(classId => ({ id: classId, classId })),
    isPersonalized: true,
    feedId: 'feed',
    feedServeId: 'serve',
  })
})

describe('useBookRecommendations', () => {
  it('drops rejected and hidden books once their listings resolve', async () => {
    mockPrefetch.mockImplementation(async (queryCache) => {
      setBookstoreInfo(queryCache, '0xlisted', { isHidden: false } as BookstoreInfo)
      setBookstoreInfo(queryCache, '0xrejected', null)
      setBookstoreInfo(queryCache, '0xhidden', { isHidden: true } as BookstoreInfo)
    })

    const { nftClassIds } = await useBookRecommendations().fetchBookRecommendations()

    // An unresolved listing keeps its book: a failed fetch must not empty the surface.
    expect(nftClassIds).toEqual(['0xlisted', '0xunresolved'])
  })
})
