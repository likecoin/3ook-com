// Feed and indexer candidates carry no `isHidden` flag, so live bookstore info is
// the only place hidden books can be dropped. Unresolved info keeps the book —
// a slow or failed metadata fetch must not blank a listing.
export function useBookVisibility() {
  const queryCache = useQueryCache()
  const isAdultContentEnabled = useAdultContentSetting()
  const { getIsRegionRestricted } = useBookRegionGate()

  function getIsBookVisibleInRegion(nftClassId: string) {
    const bookstoreInfo = getBookstoreInfoByNFTClassIdFromCache(queryCache, nftClassId)
    return !getIsRegionRestricted(bookstoreInfo?.restrictedTerritories)
  }

  function getIsBookVisible(nftClassId: string) {
    const bookstoreInfo = getBookstoreInfoByNFTClassIdFromCache(queryCache, nftClassId)
    if (getIsBookDelistedFromCache(queryCache, nftClassId)) return false
    if (!isAdultContentEnabled.value && bookstoreInfo?.isAdultOnly) return false
    return getIsBookVisibleInRegion(nftClassId)
  }

  return { getIsBookVisible, getIsBookVisibleInRegion }
}
