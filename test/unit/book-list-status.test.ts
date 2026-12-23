import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useBookListStatus } from '~/composables/use-book-list-status'

const { mockCheckItemExists, mockAddItem, mockRemoveItem, mockHandleError } = vi.hoisted(() => ({
  mockHandleError: vi.fn(),
  mockRemoveItem: vi.fn<(nftClassId: string, priceIndex: number) => Promise<undefined>>(),
  mockCheckItemExists: vi.fn<(nftClassId: string, priceIndex: number) => Promise<boolean>>(),
  mockAddItem: vi.fn<(nftClassId: string, priceIndex: number) => Promise<undefined>>(),
}))

mockNuxtImport('useUserSession', () => () => ({ loggedIn: ref(true) }))
mockNuxtImport('useI18n', () => () => ({ t: (key: string) => key }))
mockNuxtImport('useBookListStore', () => () => ({ checkItemExists: mockCheckItemExists, addItem: mockAddItem, removeItem: mockRemoveItem }))
mockNuxtImport('useToast', () => () => ({ add: vi.fn() }))
mockNuxtImport('useErrorHandler', () => () => ({ handleError: mockHandleError }))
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
    mockRemoveItem.mockReset()
    mockHandleError.mockReset()
  })

  it('reports a failed status check instead of dropping the click', async () => {
    mockCheckItemExists.mockRejectedValue(new Error('offline'))
    const { isUpdatingBookList, handleBookListButtonClickDebounced } = setUp()

    handleBookListButtonClickDebounced()
    await vi.waitFor(() => expect(mockHandleError).toHaveBeenCalledTimes(1))

    expect(mockAddItem).not.toHaveBeenCalled()
    expect(mockRemoveItem).not.toHaveBeenCalled()
    expect(isUpdatingBookList.value).toBe(false)
  })

  it('acts on the new edition\'s own status for a click right after a switch', async () => {
    const slowCheck = createDeferred<boolean>()
    // By edition rather than queued: a debounced check left by an earlier test may still land here.
    mockCheckItemExists.mockImplementation((_, index) => (index === 0 ? Promise.resolve(true) : slowCheck.promise))
    const { priceIndex, isInBookList, checkBookListStatus, handleBookListButtonClickDebounced } = setUp()
    await checkBookListStatus()
    expect(isInBookList.value).toBe(true)

    // The status still describes edition 0 until the slow re-check lands.
    priceIndex.value = 2
    await vi.waitFor(() => expect(mockCheckItemExists).toHaveBeenCalledWith('0xabc', 2))
    handleBookListButtonClickDebounced()
    await new Promise(resolve => setTimeout(resolve, 400))

    // Nothing happens on the old edition's status while the new one is unknown.
    expect(mockRemoveItem).not.toHaveBeenCalled()
    expect(mockAddItem).not.toHaveBeenCalled()
    slowCheck.resolve(false)
    await vi.waitFor(() => expect(mockAddItem).toHaveBeenCalledWith('0xabc', 2))
    expect(mockRemoveItem).not.toHaveBeenCalled()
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
