import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { useQueryCache } from '@pinia/colada'

import { useAffiliatePublishers } from '~/composables/use-affiliate-publishers'
import { usePublisherStoreRoute } from '~/composables/use-publisher-store-route'

const { mockQuery, mockFetchByWallet, mockApiFetch } = vi.hoisted(() => ({
  mockQuery: { from: '' },
  mockFetchByWallet: vi.fn(),
  mockApiFetch: vi.fn(),
}))

mockNuxtImport('useRouteQuery', () => () => (key: 'from') => mockQuery[key])
mockNuxtImport('useLocaleRoute', () => () => (route: unknown) => route)
mockNuxtImport('fetchLikerPublicInfoByWalletAddress', () => mockFetchByWallet)
mockNuxtImport('apiFetch', () => mockApiFetch)

const WALLET = '0x089519f336825608EaBbdb2d81138E8A0d1613F2'

describe('usePublisherStoreRoute', () => {
  beforeEach(() => {
    mockQuery.from = ''
  })

  it('links to the publisher page under our own channel', () => {
    const { getPublisherStoreRoute } = usePublisherStoreRoute()
    expect(getPublisherStoreRoute({ likerId: 'alice' })).toEqual({
      name: 'store-userId',
      params: { userId: 'alice' },
      query: { from: 'liker_land' },
    })
  })

  it('keeps a referrer over our own channel, the current one first', () => {
    const { getPublisherStoreRoute } = usePublisherStoreRoute()
    expect(getPublisherStoreRoute({ likerId: 'alice', referrer: '@bob' })).toMatchObject({ query: { from: '@bob' } })

    mockQuery.from = '@carol'
    expect(getPublisherStoreRoute({ likerId: 'alice', referrer: '@bob' })).toMatchObject({ query: { from: '@carol' } })
  })

  it('falls back to the wallet listing of the same tab without a Liker ID', () => {
    const { getPublisherStoreRoute } = usePublisherStoreRoute()
    expect(getPublisherStoreRoute({ wallet: WALLET, listingRouteName: 'library' })).toEqual({
      name: 'library',
      query: { owner_wallet: WALLET, from: 'liker_land' },
    })
  })
})

describe('useAffiliatePublishers', () => {
  beforeEach(() => {
    const queryCache = useQueryCache()
    queryCache.getEntries().forEach(entry => queryCache.remove(entry))
    mockFetchByWallet.mockReset().mockResolvedValue({ user: 'alice', handle: 'alicewong', displayName: 'Alice' })
    mockApiFetch.mockReset()
  })

  async function getPublisher() {
    const { publishers } = useAffiliatePublishers([WALLET])
    await flushPromises()
    await flushPromises()
    return publishers.value[0]
  }

  it('names the handle of a publisher without a curated list', async () => {
    mockApiFetch.mockResolvedValue({ active: false })
    expect(await getPublisher()).toEqual({ wallet: WALLET, name: 'Alice', likerId: 'alicewong' })
    expect(mockApiFetch).toHaveBeenCalledWith('/affiliate/alice')
  })

  it('leaves out a publisher with a curated list', async () => {
    mockApiFetch.mockResolvedValue({ active: true, affiliateClassIds: [], affiliatePublisherWallets: [], customVoices: [] })
    expect(await getPublisher()).toMatchObject({ name: 'Alice', likerId: undefined })
  })

  it('leaves out a publisher whose config is unknown', async () => {
    mockApiFetch.mockRejectedValue(new Error('down'))
    expect(await getPublisher()).toMatchObject({ name: 'Alice', likerId: undefined })
  })
})
