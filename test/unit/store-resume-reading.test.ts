import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { reactive, ref } from 'vue'
import StoreResumeReading from '~/components/StoreResumeReading.vue'

const WALLET_A = '0xAAAA'
const WALLET_B = '0xBBBB'

const mocks = vi.hoisted(() => ({
  user: undefined as unknown,
  store: undefined as unknown,
  logEvent: vi.fn(),
}))

mockNuxtImport('useUserSession', () => () => ({ user: mocks.user }))
mockNuxtImport('useBookshelfStore', () => () => mocks.store)
mockNuxtImport('useLogEvent', () => mocks.logEvent)
mockNuxtImport('useVisibility', () => () => ({ hasBeenVisible: ref(false) }))
mockNuxtImport('usePlusReadingItemAccess', () => () => ({
  getPlusReadingItemAccess: (id: string) => ({ isAccessible: id !== 'locked', isRemoved: false }),
}))

function createItem(nftClassId: string, lastOpenedTime: number) {
  return { nftClassId, nftIds: ['1'], lastOpenedTime, progress: 0.42 }
}

function createStore() {
  return reactive({
    persistedWalletAddress: WALLET_A.toLowerCase(),
    items: [createItem('owned', 1)],
    plusReadingItems: [createItem('borrowed', 3), createItem('locked', 4)],
    preLentItems: [createItem('lent', 2)],
    getShelfItemType: () => 'borrowed',
    reset: vi.fn(),
    fetchAllItems: vi.fn(),
    lazyFetchPlusReadingBooks: vi.fn(),
    lazyFetchPreLentBooks: vi.fn(),
  })
}

let user: ReturnType<typeof ref<{ evmWallet: string } | null>>
let store: ReturnType<typeof createStore>

async function mountRow() {
  const wrapper = await mountSuspended(StoreResumeReading, {
    global: {
      mocks: { $t: (key: string) => key },
      stubs: {
        StoreResumeReadingItem: {
          props: ['nftClassId'],
          emits: ['open'],
          template: '<li :data-id="nftClassId" @click="$emit(\'open\')" />',
        },
      },
    },
  })
  const getIds = () => wrapper.findAll('li').map(li => li.attributes('data-id'))
  return { wrapper, getIds }
}

describe('StoreResumeReading', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    user = ref({ evmWallet: WALLET_A })
    store = createStore()
    mocks.user = user
    mocks.store = store
  })

  it('mixes owned and borrowed books, leaving out locked borrows', async () => {
    const { getIds } = await mountRow()
    expect(getIds()).toEqual(['borrowed', 'lent', 'owned'])
  })

  it('renders nothing without unfinished books', async () => {
    store.items = []
    store.plusReadingItems = []
    store.preLentItems = []
    const { wrapper } = await mountRow()
    expect(wrapper.find('section').exists()).toBe(false)
  })

  it('hides the previous account\'s books and reloads on wallet change', async () => {
    const { getIds } = await mountRow()
    store.fetchAllItems.mockClear()
    user.value = { evmWallet: WALLET_B }
    await flushPromises()
    expect(getIds()).toEqual([])
    expect(store.fetchAllItems).toHaveBeenCalledWith({ walletAddress: WALLET_B })
    expect(store.reset.mock.invocationCallOrder[0]).toBeLessThan(store.fetchAllItems.mock.invocationCallOrder[0]!)
  })

  it('logs the opened book', async () => {
    const { wrapper } = await mountRow()
    await wrapper.find('li').trigger('click')
    expect(mocks.logEvent).toHaveBeenCalledWith('store_resume_reading_click', {
      nft_class_id: 'borrowed',
      shelf_item_type: 'borrowed',
      index: 0,
      progress: 42,
    })
  })
})
