import { BookEndModal } from '#components'
import type { BookEndModalResult } from '~/components/BookEndModal.props'

/**
 * End-of-book prompt shared by the EPUB and PDF readers, opened once per read.
 * Disabled for previews (they have their own CTA, see `usePreviewEndModal`)
 * and for uploaded books, which have neither a shelf status nor a store page.
 */
export function useBookEndModal(params: {
  nftClassId: MaybeRef<string>
  isLibraryBook: Ref<boolean>
  isEnabled: boolean
}) {
  if (!params.isEnabled) {
    return { handleBookEndBoundary: (_isAtEnd: boolean) => {} }
  }

  const bookInfo = useBookInfo({ nftClassId: params.nftClassId })

  const localeRoute = useLocaleRoute()
  const { isApp } = useAppDetection()
  const overlay = useOverlay()
  const modal = overlay.create(BookEndModal)
  // Book cards navigate by link, which would otherwise leave this app-root overlay open.
  useCloseOverlayOnNavigate(() => modal.close())
  // Once per read: re-reading the last pages must not re-prompt.
  let hasShown = false
  // Arm only once the reader has been somewhere before the end, so restoring
  // a saved last-page position (or clamping onto it) never prompts.
  let isArmed = false
  // Reached while read aloud: the prompt waits until the narration stops,
  // so it neither covers the player nor talks over the last page.
  let isDeferred = false
  const { isTTSActive } = useTTSPlayingState()
  watch(isTTSActive, (isActive) => {
    if (isActive || !isDeferred) return
    isDeferred = false
    void openBookEndModal()
  })

  async function openBookEndModal() {
    if (hasShown) return
    hasShown = true

    const nftClassId = toValue(params.nftClassId)
    const isBorrowed = params.isLibraryBook.value
    useLogEvent('reader_book_end_modal_open', {
      nft_class_id: nftClassId,
      is_borrowed: isBorrowed,
    })

    const result = await modal.open({ nftClassId, isBorrowed }).result as BookEndModalResult | undefined

    if (result === 'collect') {
      useLogEvent('reader_book_end_collect_click', { nft_class_id: nftClassId })
      await navigateTo(bookInfo.getProductPageRoute({
        llMedium: 'book-end',
        llSource: 'reader',
      }))
    }
    else if (result === 'explore') {
      useLogEvent('reader_book_end_explore_click', {
        nft_class_id: nftClassId,
        is_borrowed: isBorrowed,
      })
      await navigateTo(localeRoute({
        // The app hides the store.
        name: isBorrowed || isApp.value ? 'library' : 'store',
        query: { ll_medium: 'book-end', ll_source: 'reader' },
      }))
    }
  }

  function handleBookEndBoundary(isAtEnd: boolean) {
    if (!isAtEnd) {
      isArmed = true
      isDeferred = false
      return
    }
    if (!isArmed) return
    if (isTTSActive.value) {
      isDeferred = true
      return
    }
    void openBookEndModal()
  }

  return { handleBookEndBoundary }
}
