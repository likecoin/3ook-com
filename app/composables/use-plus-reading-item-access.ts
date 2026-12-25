import { getHasFreeEdition, getIsPlusReadingRemoved } from '~~/shared/utils/bookstore'

export function usePlusReadingItemAccess() {
  const bookshelfStore = useBookshelfStore()
  const queryCache = useQueryCache()
  const { isLikerPlus, isExpiredLikerPlus } = useSubscription()

  // Active Plus reads any borrowed book; free-edition borrows stay readable without
  // it. A lapsed member's paid borrows render locked (resubscribe CTA), free ones don't.
  const isActivePlusReadingAccessible = computed(() => isLikerPlus.value && !isExpiredLikerPlus.value)

  // Both flags read the same listing, so they're derived together: one lookup per
  // item, and no way for a book to render accessible and removed at once.
  function getPlusReadingItemAccess(nftClassId: string) {
    // A pre-lent grant stands on its own, independent of the library listing.
    if (bookshelfStore.preLentNFTClassIds.includes(nftClassId)) {
      return { isAccessible: true, isRemoved: false }
    }
    const info = getBookstoreInfoByNFTClassIdFromCache(queryCache, nftClassId)
    // A book pulled from the library is gone for every borrower, Plus or not.
    if (getIsPlusReadingRemoved(info)) return { isAccessible: false, isRemoved: true }
    // Free books never lock behind a resubscribe CTA; the reader gate backstops.
    const isAccessible = isActivePlusReadingAccessible.value
      || (!!info?.isPlusReadingEnabled && getHasFreeEdition(info?.prices))
    return { isAccessible, isRemoved: false }
  }

  return { getPlusReadingItemAccess }
}
