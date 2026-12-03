import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { useBookEndModal } from '~/composables/use-book-end-modal'

const { mockModalOpen, mockLogEvent, mockNavigateTo } = vi.hoisted(() => ({
  mockModalOpen: vi.fn(),
  mockLogEvent: vi.fn(),
  mockNavigateTo: vi.fn(),
}))

mockNuxtImport('useOverlay', () => () => ({
  create: () => ({ open: mockModalOpen, close: vi.fn() }),
}))

mockNuxtImport('useLogEvent', () => mockLogEvent)

mockNuxtImport('navigateTo', () => mockNavigateTo)

mockNuxtImport('useLocaleRoute', () => () => (route: unknown) => route)

mockNuxtImport('useBookInfo', () => () => ({
  getProductPageRoute: () => ({}),
}))

function setup({ isLibraryBook = false } = {}) {
  return useBookEndModal({
    nftClassId: '0xabc',
    isLibraryBook: ref(isLibraryBook),
    isEnabled: true,
  }).handleBookEndBoundary
}

beforeEach(() => {
  useTTSPlayingState().isTTSActive.value = false
  mockModalOpen.mockReset()
  mockModalOpen.mockReturnValue({ result: Promise.resolve(undefined) })
  mockLogEvent.mockClear()
  mockNavigateTo.mockClear()
})

describe('useBookEndModal', () => {
  // A PDF opened at page 1 reports that page once on load and nothing else
  // until the first turn, which on a two-page PDF already lands on the end.
  it('opens on the first turn after an initial non-end report', () => {
    const handleBookEndBoundary = setup()
    handleBookEndBoundary(false)
    handleBookEndBoundary(true)
    expect(mockModalOpen).toHaveBeenCalledOnce()
  })

  it('stays closed when the restored position is already the end', () => {
    const handleBookEndBoundary = setup()
    handleBookEndBoundary(true)
    expect(mockModalOpen).not.toHaveBeenCalled()
  })

  // A PDF reports a clamped stored page on load and again from the clamp itself.
  it('stays closed across repeated end reports during restore', () => {
    const handleBookEndBoundary = setup()
    handleBookEndBoundary(true)
    handleBookEndBoundary(true)
    expect(mockModalOpen).not.toHaveBeenCalled()
  })

  it('opens only once per read', () => {
    const handleBookEndBoundary = setup()
    handleBookEndBoundary(false)
    handleBookEndBoundary(true)
    handleBookEndBoundary(false)
    handleBookEndBoundary(true)
    expect(mockModalOpen).toHaveBeenCalledOnce()
  })

  it('waits for the narration to stop before opening', async () => {
    const { isTTSActive } = useTTSPlayingState()
    const handleBookEndBoundary = setup()
    handleBookEndBoundary(false)
    isTTSActive.value = true
    await nextTick()
    handleBookEndBoundary(true)
    expect(mockModalOpen).not.toHaveBeenCalled()
    isTTSActive.value = false
    await nextTick()
    expect(mockModalOpen).toHaveBeenCalledOnce()
  })

  it('drops the wait when the narration leaves the last page', async () => {
    const { isTTSActive } = useTTSPlayingState()
    const handleBookEndBoundary = setup()
    handleBookEndBoundary(false)
    isTTSActive.value = true
    await nextTick()
    handleBookEndBoundary(true)
    handleBookEndBoundary(false)
    isTTSActive.value = false
    await nextTick()
    expect(mockModalOpen).not.toHaveBeenCalled()
  })

  it('does nothing when disabled', () => {
    const { handleBookEndBoundary } = useBookEndModal({
      nftClassId: '0xabc',
      isLibraryBook: ref(false),
      isEnabled: false,
    })
    handleBookEndBoundary(false)
    handleBookEndBoundary(true)
    expect(mockModalOpen).not.toHaveBeenCalled()
  })

  it('sends a borrowed reader who explores to the library', async () => {
    mockModalOpen.mockReturnValue({ result: Promise.resolve('explore') })
    const handleBookEndBoundary = setup({ isLibraryBook: true })
    handleBookEndBoundary(false)
    handleBookEndBoundary(true)
    await vi.waitFor(() => expect(mockNavigateTo).toHaveBeenCalledOnce())
    expect(mockModalOpen).toHaveBeenCalledWith({ nftClassId: '0xabc', isBorrowed: true })
    expect(mockNavigateTo).toHaveBeenCalledWith(expect.objectContaining({ name: 'library' }))
  })
})
