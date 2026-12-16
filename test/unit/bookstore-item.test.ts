import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import BookstoreItem from '~/components/BookstoreItem.vue'

const { mockState } = vi.hoisted(() => ({
  mockState: {
    subdomainLikerId: '',
    query: {} as Record<string, string>,
    currency: 'usd',
    merchPricingItem: undefined as Record<string, unknown> | undefined,
    isApp: false,
  },
}))

mockNuxtImport('useAppDetection', () => () => ({ isApp: computed(() => mockState.isApp) }))
mockNuxtImport('usePaymentCurrency', () => () => ({ displayCurrency: computed(() => mockState.currency) }))
mockNuxtImport('usePublisherSubdomainLikerId', () => () => mockState.subdomainLikerId)
mockNuxtImport('useRouteQuery', () => () => (key: string) => mockState.query[key] || '')
// The real one pulls in the bookshelf store, which needs wagmi; only the route
// builder matters here, and it takes the card's query as given.
mockNuxtImport('useBookInfo', () => ({ nftClassId }: { nftClassId: string }) => {
  const localeRoute = useLocaleRoute()
  return {
    coverSrc: ref(''),
    name: ref(''),
    authorName: ref(''),
    minPrice: ref(0),
    minPricingItem: ref(mockState.merchPricingItem),
    isPlusReadingEnabled: ref(false),
    isDisplayOnly: ref(false),
    isNonNFT: ref(!!mockState.merchPricingItem),
    nftClassOwnerWalletAddress: ref(''),
    getAuthorPageRoute: () => ({ name: 'store' }),
    getProductPageRoute: ({ query }: { query?: Record<string, string> }) => localeRoute({
      name: 'store-nftClassId',
      params: { nftClassId },
      query,
    }),
  }
})

const NFT_CLASS_ID = '0x1234567890abcdef1234567890abcdef12345678'

async function getBookLinks(props: Record<string, unknown> = {}) {
  const wrapper = await mountSuspended(BookstoreItem, {
    props: { nftClassId: NFT_CLASS_ID, likeRank: 1, ...props },
  })
  return wrapper.findAll('a')
    .map(link => new URL(link.attributes('href')!, 'https://3ook.com'))
    .filter(url => url.pathname.endsWith(NFT_CLASS_ID))
}

beforeEach(() => {
  mockState.subdomainLikerId = ''
  mockState.query = {}
  mockState.currency = 'usd'
  setUser(null)
  mockState.merchPricingItem = undefined
  mockState.isApp = false
})

// Mocking useUserSession would also break the i18n plugin, so seed its state.
function setUser(user: Record<string, unknown> | null) {
  useState('nuxt-session').value = user && { user }
}

function getPlusRowClasses(wrapper: Awaited<ReturnType<typeof mountSuspended>>) {
  return wrapper.findComponent({ name: 'PlusMemberPrice' }).element.parentElement?.classList
}

// A BOOX reader: HK$1,998, or HK$1,698 for yearly Plus.
async function mountMerchItem(props: Record<string, unknown> = {}) {
  mockState.currency = 'hkd'
  mockState.merchPricingItem = {
    price: 249.99,
    priceInDecimalByCurrency: { hkd: 199800 },
    plusPrice: 214.99,
    plusPriceInDecimalByCurrency: { hkd: 169800 },
  }
  return mountSuspended(BookstoreItem, {
    props: { nftClassId: NFT_CLASS_ID, price: 249.99, priceOverride: { hkd: 199800 }, ...props },
  })
}

describe('BookstoreItem', () => {
  it('tags book links with the subdomain publisher as from', async () => {
    mockState.subdomainLikerId = 'ckxpress'
    const links = await getBookLinks({ tag: 'latest' })

    // The cover and the like-rank staking link.
    expect(links).toHaveLength(2)
    for (const url of links) {
      expect(url.searchParams.get('from')).toBe('@ckxpress')
      expect(url.searchParams.get('tag')).toBe('latest')
    }
  })

  it('keeps an explicit referrer on the subdomain', async () => {
    mockState.subdomainLikerId = 'ckxpress'
    mockState.query = { from: '@zkcjwp' }
    const links = await getBookLinks()

    expect(links.map(url => url.searchParams.get('from'))).toEqual(['@zkcjwp', '@zkcjwp'])
  })

  it('leaves book links on the apex without from', async () => {
    mockState.query = { from: '@zkcjwp' }
    const links = await getBookLinks()

    expect(links).toHaveLength(2)
    for (const url of links) expect(url.searchParams.has('from')).toBe(false)
  })

  it('tags the chart card link as well', async () => {
    mockState.subdomainLikerId = 'ckxpress'
    const links = await getBookLinks({ variant: 'chart', rank: 1 })

    expect(links.map(url => url.searchParams.get('from'))).toEqual(['@ckxpress'])
  })

  it('shows a non-member the Plus price under a paid book', async () => {
    const wrapper = await mountSuspended(BookstoreItem, {
      props: { nftClassId: NFT_CLASS_ID, price: 9.99 },
    })

    expect(wrapper.text()).toContain('US$9.99')
    expect(wrapper.text()).toContain('US$7.99')
    expect(wrapper.find('.line-through').exists()).toBe(false)
    expect(getPlusRowClasses(wrapper)).not.toContain('-order-1')
  })

  it('shows a free book its price on the web and none in the app', async () => {
    const props = { nftClassId: NFT_CLASS_ID, price: 0, shouldShowPlusReadingIcon: true }
    const web = await mountSuspended(BookstoreItem, { props })
    expect(web.text()).toContain('Free')

    mockState.isApp = true
    const app = await mountSuspended(BookstoreItem, { props })
    expect(app.text()).not.toContain('Free')
  })

  it('hides the price when asked to', async () => {
    const wrapper = await mountSuspended(BookstoreItem, {
      props: { nftClassId: NFT_CLASS_ID, price: 9.99, isPriceHidden: true },
    })

    expect(wrapper.text()).not.toContain('US$')
  })

  it('shows a Plus member the member price over the struck-through list price', async () => {
    setUser({ isLikerPlus: true, likerPlusPeriod: 'month' })
    const wrapper = await mountSuspended(BookstoreItem, {
      props: { nftClassId: NFT_CLASS_ID, price: 9.99 },
    })

    expect(wrapper.text()).toContain('US$7.99')
    expect(wrapper.find('.line-through').text()).toBe('US$9.99')
    expect(getPlusRowClasses(wrapper)).toContain('-order-1')
  })

  it('shows no Plus price under a free book', async () => {
    const wrapper = await mountSuspended(BookstoreItem, {
      props: { nftClassId: NFT_CLASS_ID, price: 0 },
    })

    expect(wrapper.findComponent({ name: 'PlusMemberPrice' }).exists()).toBe(false)
  })

  it('shows no Plus price under a book on a referred visit', async () => {
    mockState.query = { from: '@zkcjwp' }
    const wrapper = await mountSuspended(BookstoreItem, {
      props: { nftClassId: NFT_CLASS_ID, price: 9.99 },
    })

    expect(wrapper.findComponent({ name: 'PlusMemberPrice' }).exists()).toBe(false)
  })

  it('shows the Plus price on our own from=liker_land visit', async () => {
    mockState.query = { from: 'liker_land' }
    const wrapper = await mountSuspended(BookstoreItem, {
      props: { nftClassId: NFT_CLASS_ID, price: 9.99 },
    })

    expect(wrapper.text()).toContain('US$7.99')
  })

  it('hides the member price from a Plus member when the listing says so', async () => {
    setUser({ isLikerPlus: true, likerPlusPeriod: 'month' })
    const wrapper = await mountSuspended(BookstoreItem, {
      props: { nftClassId: NFT_CLASS_ID, price: 9.99, isPlusDiscountHidden: true },
    })

    expect(wrapper.findComponent({ name: 'PlusMemberPrice' }).exists()).toBe(false)
    expect(wrapper.find('.line-through').exists()).toBe(false)
    expect(wrapper.text()).toContain('US$9.99')
  })

  it('hides the teased member price from a non-member when the listing says so', async () => {
    const wrapper = await mountSuspended(BookstoreItem, {
      props: { nftClassId: NFT_CLASS_ID, price: 9.99, isPlusDiscountHidden: true },
    })

    expect(wrapper.findComponent({ name: 'PlusMemberPrice' }).exists()).toBe(false)
  })

  it('teases the member price on a referred visit when the listing allows it', async () => {
    mockState.query = { from: '@zkcjwp' }
    const wrapper = await mountSuspended(BookstoreItem, {
      props: { nftClassId: NFT_CLASS_ID, price: 9.99, isPlusDiscountHidden: false },
    })

    expect(wrapper.findComponent({ name: 'PlusMemberPrice' }).props('price')).toBe('US$7.99')
  })

  it('teases a gift item\'s annual member price to a non-member', async () => {
    const wrapper = await mountMerchItem()
    const memberPrice = wrapper.findComponent({ name: 'PlusMemberPrice' })

    expect(wrapper.text()).toContain('HK$1,998')
    expect(memberPrice.props()).toMatchObject({ price: 'HK$1,698', isYearly: true })
    expect(wrapper.find('.line-through').exists()).toBe(false)
  })

  it('teases a gift item\'s annual member price to a monthly Plus member', async () => {
    setUser({ isLikerPlus: true, likerPlusPeriod: 'month' })
    const wrapper = await mountMerchItem()

    expect(wrapper.findComponent({ name: 'PlusMemberPrice' }).props('price')).toBe('HK$1,698')
    expect(wrapper.find('.line-through').exists()).toBe(false)
  })

  it('teases a gift item\'s annual member price on a referred visit', async () => {
    mockState.query = { from: '@zkcjwp' }
    const wrapper = await mountMerchItem()

    expect(wrapper.findComponent({ name: 'PlusMemberPrice' }).props('price')).toBe('HK$1,698')
  })

  it('keeps a gift item\'s member price where the listing hides the book discount', async () => {
    setUser({ isLikerPlus: true, likerPlusPeriod: 'year' })
    const wrapper = await mountMerchItem({ isPlusDiscountHidden: true })

    expect(wrapper.findComponent({ name: 'PlusMemberPrice' }).props('price')).toBe('HK$1,698')
    expect(wrapper.find('.line-through').text()).toBe('HK$1,998')
  })

  it('gives a yearly Plus member the gift item\'s member price', async () => {
    setUser({ isLikerPlus: true, likerPlusPeriod: 'year' })
    const wrapper = await mountMerchItem()

    expect(wrapper.findComponent({ name: 'PlusMemberPrice' }).props('price')).toBe('HK$1,698')
    expect(wrapper.find('.line-through').text()).toBe('HK$1,998')
  })
})
