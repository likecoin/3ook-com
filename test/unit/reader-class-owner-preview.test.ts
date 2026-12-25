import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { defineComponent, h } from 'vue'
import ReaderPage from '~/pages/reader.vue'

const NFT_CLASS_ID = '0xabc'

const state = vi.hoisted(() => ({
  query: {} as Record<string, string>,
  hasLoggedIn: true,
  isOwner: false,
  isLikerPlus: false,
  isPlusReadingEnabled: false,
  ownedNFTId: undefined as string | undefined,
  plusReadingBookIds: [] as string[],
}))
const mocks = vi.hoisted(() => ({
  navigateTo: vi.fn(),
  checkIsClassOwner: vi.fn(),
  lazyFetchPlusReadingBooks: vi.fn(),
  notifyReaderAccessDenied: vi.fn(() => ({})),
}))

mockNuxtImport('useI18n', () => () => ({ t: (key: string) => key }))
mockNuxtImport('navigateTo', () => mocks.navigateTo)
mockNuxtImport('useRoute', () => () => ({ query: state.query, name: 'reader-epub', meta: {} }))
mockNuxtImport('useRouteQuery', () => () => (key: string, fallback = '') => state.query[key] ?? fallback)
mockNuxtImport('useLocaleRoute', () => () => (route: unknown) => route)
mockNuxtImport('useRouteBaseName', () => () => () => 'reader-epub')
mockNuxtImport('useUserSession', () => () => ({ loggedIn: ref(state.hasLoggedIn), user: ref({ evmWallet: '0x1' }) }))
mockNuxtImport('useSubscription', () => () => ({ isLikerPlus: ref(state.isLikerPlus), isExpiredLikerPlus: ref(false) }))
mockNuxtImport('useUserBookOwnership', () => () => ({ checkOwnership: async () => state.isOwner }))
mockNuxtImport('useClassOwnership', () => () => ({
  checkIsClassOwner: mocks.checkIsClassOwner,
}))
mockNuxtImport('useReaderAccessDeniedNotice', () => () => ({
  notifyReaderAccessDenied: mocks.notifyReaderAccessDenied,
}))
mockNuxtImport('ensureNFTClassAggregatedMetadataThroughCache', () => async () => {})
mockNuxtImport('useBookshelfStore', () => () => ({
  get plusReadingBookIds() { return state.plusReadingBookIds },
  preLentNFTClassIds: [],
  lazyFetchPlusReadingBooks: mocks.lazyFetchPlusReadingBooks,
}))
mockNuxtImport('useBookInfo', () => () => ({
  name: ref('Book'),
  coverSrc: ref(''),
  authorName: ref('Author'),
  nftClassOwnerWalletAddress: ref(''),
  isPlusReadingEnabled: ref(state.isPlusReadingEnabled),
  isPlusReadingRemoved: ref(false),
  isPreviewEnabled: ref(false),
  hasFreeEdition: ref(false),
  isCustomMessageEnabled: ref(true),
  firstUserOwnedNFTId: ref(state.ownedNFTId),
  getProductPageRoute: () => ({ name: 'store-nftClassId' }),
}))

async function openReader() {
  let reader!: ReturnType<typeof useReader>
  await mountSuspended(ReaderPage, {
    global: {
      stubs: {
        NuxtPage: defineComponent({
          setup() {
            reader = useReader()
            return () => h('div')
          },
        }),
      },
    },
  })
  return reader
}

beforeEach(() => {
  useRuntimeConfig().public.likeCoinAPIEndpoint = 'https://api.example.com'
  Object.assign(state, {
    query: { nft_class_id: NFT_CLASS_ID, index: '1' },
    hasLoggedIn: true,
    isOwner: false,
    isLikerPlus: false,
    isPlusReadingEnabled: false,
    ownedNFTId: undefined,
    plusReadingBookIds: [],
  })
  mocks.navigateTo.mockReset()
  mocks.notifyReaderAccessDenied.mockClear()
  mocks.lazyFetchPlusReadingBooks.mockReset()
  mocks.checkIsClassOwner.mockReset().mockResolvedValue(false)
})

describe('reader gate for the class owner', () => {
  it('opens any file of their book without nft_id', async () => {
    mocks.checkIsClassOwner.mockResolvedValue(true)
    const reader = await openReader()
    expect(mocks.navigateTo).not.toHaveBeenCalled()
    expect(reader.isClassOwnerPreview.value).toBe(true)
    const { searchParams } = new URL(reader.bookFileURLWithCORS.value)
    expect(Object.fromEntries(searchParams)).toEqual({ class_id: NFT_CLASS_ID, index: '1', custom_message: '0' })
  })

  it('drops an nft_id they do not hold', async () => {
    state.query.nft_id = '7'
    mocks.checkIsClassOwner.mockResolvedValue(true)
    expect((await openReader()).nftId.value).toBeUndefined()
  })

  it('previews a library book rather than borrowing it', async () => {
    Object.assign(state, { isLikerPlus: true, isPlusReadingEnabled: true })
    mocks.checkIsClassOwner.mockResolvedValue(true)
    expect((await openReader()).isClassOwnerPreview.value).toBe(true)
  })

  it('keeps an existing borrow a library read', async () => {
    Object.assign(state, {
      isLikerPlus: true,
      isPlusReadingEnabled: true,
      plusReadingBookIds: [NFT_CLASS_ID],
    })
    mocks.checkIsClassOwner.mockResolvedValue(true)
    expect((await openReader()).isClassOwnerPreview.value).toBe(false)
    expect(mocks.navigateTo).not.toHaveBeenCalled()
  })

  it('previews a book whose borrow was returned on another device', async () => {
    Object.assign(state, {
      isLikerPlus: true,
      isPlusReadingEnabled: true,
      plusReadingBookIds: [NFT_CLASS_ID],
    })
    mocks.checkIsClassOwner.mockResolvedValue(true)
    mocks.lazyFetchPlusReadingBooks.mockImplementation(async () => {
      state.plusReadingBookIds = []
    })
    expect((await openReader()).isClassOwnerPreview.value).toBe(true)
  })

  it('keeps reading as an NFT owner when they hold a copy', async () => {
    Object.assign(state, { isOwner: true, ownedNFTId: '7' })
    mocks.checkIsClassOwner.mockResolvedValue(true)
    const reader = await openReader()
    expect(reader.isClassOwnerPreview.value).toBe(false)
    expect(reader.nftId.value).toBe('7')
  })
})

describe('useIsClassOwnerPreview', () => {
  it('stops applying once the reader moves on to another book', async () => {
    const nftClassId = ref('0xABC')
    let isClassOwnerPreview!: Ref<boolean>
    await mountSuspended(defineComponent({
      setup() {
        provideClassOwnerPreview().value = NFT_CLASS_ID
        return () => h(defineComponent({
          setup() {
            isClassOwnerPreview = useIsClassOwnerPreview(nftClassId)
            return () => h('div')
          },
        }))
      },
    }))
    expect(isClassOwnerPreview.value).toBe(true)
    nftClassId.value = '0xdef'
    expect(isClassOwnerPreview.value).toBe(false)
  })
})

describe('reader gate for everyone else', () => {
  it('sends a signed-in stranger to the shelf with an explanation', async () => {
    const reader = await openReader()
    expect(reader.isClassOwnerPreview.value).toBe(false)
    expect(mocks.notifyReaderAccessDenied).toHaveBeenCalledOnce()
    expect(mocks.navigateTo).toHaveBeenCalledExactlyOnceWith({ name: 'shelf', query: state.query })
  })

  it('sends a guest to the shelf without asking the chain', async () => {
    state.hasLoggedIn = false
    await openReader()
    expect(mocks.checkIsClassOwner).not.toHaveBeenCalled()
    expect(mocks.notifyReaderAccessDenied).not.toHaveBeenCalled()
    expect(mocks.navigateTo).toHaveBeenCalledExactlyOnceWith({ name: 'shelf', query: state.query })
  })

  it('lets a library reader borrow without refreshing their shelf first', async () => {
    Object.assign(state, { isLikerPlus: true, isPlusReadingEnabled: true })
    expect((await openReader()).isClassOwnerPreview.value).toBe(false)
    expect(mocks.lazyFetchPlusReadingBooks).not.toHaveBeenCalled()
    expect(mocks.navigateTo).not.toHaveBeenCalled()
  })

  it('leaves preview=1 to the truncated preview, class owner or not', async () => {
    state.query.preview = '1'
    mocks.checkIsClassOwner.mockResolvedValue(true)
    expect((await openReader()).isClassOwnerPreview.value).toBe(false)
    expect(mocks.navigateTo).toHaveBeenCalledExactlyOnceWith({ name: 'store-nftClassId' })
  })
})
