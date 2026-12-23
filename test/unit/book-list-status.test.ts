import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useBookListStatus } from '~/composables/use-book-list-status'

const { mockCheckItemExists, mockAddItem } = vi.hoisted(() => ({
  mockCheckItemExists: vi.fn<(nftClassId: string, priceIndex: number) => Promise<boolean>>(),
  mockAddItem: vi.fn<(nftClassId: string, priceIndex: number) => Promise<undefined>>(),
}))

mockNuxtImport('useUserSession', () => () => ({ loggedIn: ref(true) }))
mockNuxtImport('useI18n', () => () => ({ t: (key: string) => key }))
mockNuxtImport('useBookListStore', () => () => ({ checkItemExists: mockCheckItemExists, addItem: mockAddItem }))
mockNuxtImport('useToast', () => () => ({ add: vi.fn() }))
mockNuxtImport('useErrorHandler', () => () => ({ handleError: vi.fn() }))
mockNuxtImport('useLocaleRoute', () => () => vi.fn())
mockNuxtImport('useAccountStore', () => () => ({ login: vi.fn() }))

function createDeferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

function setUp() {
  const priceIndex = ref(0)
  const status = useBookListStatus({
    nftClassId: ref('0xabc'),
    priceIndex,
    bookName: ref('Book'),
    getLogPayload: () => ({}),
  })
  return { priceIndex, ...status }
}

describe('useBookListStatus checkBookListStatus', () => {
  beforeEach(() => {
    mockCheckItemExists.mockReset()
  })

  it('checks again with the new index when it changed mid-flight', async () => {
    const firstCheck = createDeferred<boolean>()
    mockCheckItemExists
      .mockReturnValueOnce(firstCheck.promise)
      .mockResolvedValueOnce(true)
    const { priceIndex, isInBookList, checkBookListStatus } = setUp()

    const check = checkBookListStatus()
    priceIndex.value = 2
    // A check started while one is in flight must not be lost.
    await checkBookListStatus()
    firstCheck.resolve(false)
    await check

    expect(mockCheckItemExists.mock.calls).toEqual([['0xabc', 0], ['0xabc', 2]])
    expect(isInBookList.value).toBe(true)
  })

  it('checks once when nothing changed mid-flight', async () => {
    mockCheckItemExists.mockResolvedValueOnce(true)
    const { isInBookList, checkBookListStatus } = setUp()

    await checkBookListStatus()

    expect(mockCheckItemExists).toHaveBeenCalledTimes(1)
    expect(isInBookList.value).toBe(true)
  })
})

describe('useBookListStatus toggle', () => {
  beforeEach(() => {
    mockCheckItemExists.mockReset()
    mockAddItem.mockReset()
  })

  it('leaves the button to the new edition when it changed mid-save', async () => {
    const save = createDeferred<undefined>()
    mockAddItem.mockReturnValueOnce(save.promise)
    mockCheckItemExists.mockResolvedValue(false)
    const { priceIndex, isInBookList, handleBookListButtonClickDebounced } = setUp()

    handleBookListButtonClickDebounced()
    await vi.waitFor(() => expect(mockAddItem).toHaveBeenCalledWith('0xabc', 0))
    priceIndex.value = 2
    save.resolve(undefined)
    await vi.waitFor(() => expect(mockCheckItemExists).toHaveBeenCalledWith('0xabc', 2))

    expect(isInBookList.value).toBe(false)
  })
})
