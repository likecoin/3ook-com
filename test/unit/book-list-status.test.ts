import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, ref } from 'vue'
import type { EffectScope } from 'vue'
import { useBookListStatus } from '~/composables/use-book-list-status'

const { mockCheckItemExists, mockAddItem, mockRemoveItem, mockHandleError } = vi.hoisted(() => ({
  mockHandleError: vi.fn(),
  mockRemoveItem: vi.fn<(nftClassId: string, priceIndex: number) => Promise<undefined>>(),
  mockCheckItemExists: vi.fn<(nftClassId: string, priceIndex: number) => Promise<boolean>>(),
  mockAddItem: vi.fn<(nftClassId: string, priceIndex: number) => Promise<undefined>>(),
}))

// Read when the composable runs, by which time this ref exists.
const sessionWallet = ref('0xA')
mockNuxtImport('useUserSession', () => () => ({
  loggedIn: ref(true),
  user: computed(() => ({ evmWallet: sessionWallet.value })),
}))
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

const scopes: EffectScope[] = []

function setUp(nftClassId = '0xabc') {
  const priceIndex = ref(0)
  const scope = effectScope()
  scopes.push(scope)
  const status = scope.run(() => useBookListStatus({
    nftClassId: ref(nftClassId),
    priceIndex,
    bookName: ref('Book'),
    getLogPayload: () => ({}),
  }))!
  return { priceIndex, ...status }
}

// The composable debounces its check (100ms) and its click (300ms);
// let both run out, so none lands in the next test and answers from its mocks.
afterEach(async () => {
  scopes.splice(0).forEach(scope => scope.stop())
  await new Promise(resolve => setTimeout(resolve, 350))
})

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
    sessionWallet.value = '0xA'
  })

  it('checks the list again when the account changes', async () => {
    mockCheckItemExists.mockResolvedValue(true)
    const { isInBookList, checkBookListStatus } = setUp()
    await checkBookListStatus()
    expect(isInBookList.value).toBe(true)

    mockCheckItemExists.mockResolvedValue(false)
    sessionWallet.value = '0xB'
    await vi.waitFor(() => expect(isInBookList.value).toBe(false))
  })

  it('drops the toggle when the account changed during the status lookup', async () => {
    const lookup = createDeferred<boolean>()
    mockCheckItemExists.mockReturnValue(lookup.promise)
    const { isUpdatingBookList, handleBookListButtonClickDebounced } = setUp()

    handleBookListButtonClickDebounced()
    await vi.waitFor(() => expect(mockCheckItemExists).toHaveBeenCalled())
    sessionWallet.value = '0xB'
    lookup.resolve(false)
    await vi.waitFor(() => expect(isUpdatingBookList.value).toBe(false))

    expect(mockAddItem).not.toHaveBeenCalled()
    expect(mockRemoveItem).not.toHaveBeenCalled()
  })

  it('keeps a save that lands while an older background check is pending', async () => {
    const classId = '0xlate'
    const lateCheck = createDeferred<boolean>()
    // The background check asks first, the click's own lookup second, the re-check last.
    // Counted per book: a check left by an earlier test may still land here.
    let ownCalls = 0
    mockCheckItemExists.mockImplementation((id) => {
      if (id !== classId) return Promise.resolve(false)
      ownCalls += 1
      if (ownCalls === 1) return lateCheck.promise
      return Promise.resolve(ownCalls > 2)
    })
    const { isInBookList, checkBookListStatus, handleBookListButtonClickDebounced } = setUp(classId)

    const backgroundCheck = checkBookListStatus()
    handleBookListButtonClickDebounced()
    await vi.waitFor(() => expect(mockAddItem).toHaveBeenCalledWith(classId, 0))
    await vi.waitFor(() => expect(isInBookList.value).toBe(true))
    // Answered before the save, so it still says the book is not in the list.
    lateCheck.resolve(false)
    await backgroundCheck

    expect(isInBookList.value).toBe(true)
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
    // Its own book: a debounced click or check left by an earlier test may still land here.
    const classId = '0xswitch'
    const getCallsFor = (mock: typeof mockAddItem) => mock.mock.calls.filter(([id]) => id === classId)
    const slowCheck = createDeferred<boolean>()
    mockCheckItemExists.mockImplementation((_, index) => (index === 0 ? Promise.resolve(true) : slowCheck.promise))
    const { priceIndex, isInBookList, checkBookListStatus, handleBookListButtonClickDebounced } = setUp(classId)
    await checkBookListStatus()
    expect(isInBookList.value).toBe(true)

    // The status still describes edition 0 until the slow re-check lands.
    priceIndex.value = 2
    await vi.waitFor(() => expect(mockCheckItemExists).toHaveBeenCalledWith(classId, 2))
    handleBookListButtonClickDebounced()
    await new Promise(resolve => setTimeout(resolve, 400))

    // Nothing happens on the old edition's status while the new one is unknown.
    expect(getCallsFor(mockRemoveItem)).toEqual([])
    expect(getCallsFor(mockAddItem)).toEqual([])
    slowCheck.resolve(false)
    await vi.waitFor(() => expect(getCallsFor(mockAddItem)).toEqual([[classId, 2]]))
    expect(getCallsFor(mockRemoveItem)).toEqual([])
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
