export interface BookshelfItem {
  nftClassId: string
  nftIds: string[]
  acquiredAt: number
  lastOpenedTime: number
  progress: number
  completedAt?: number | null
  didNotFinishAt?: number | null
  archivedAt?: number | null
  totalReadingTimeMs: number
  totalTTSListeningTimeMs: number
}

export const useBookshelfStore = defineStore('bookshelf', () => {
  const { loggedIn: hasLoggedIn } = useUserSession()
  const queryCache = useQueryCache()
  const likeNFTClassContract = useLikeNFTClassContract()
  const bookSettingsStore = useBookSettingsStore()
  const preLentBookSessionAPI = usePreLentBookSessionAPI()

  const nftClassIds = ref<string[]>([])
  const tokenIdsByNFTClassId = ref<Record<string, string[]>>({})
  // When each owned book was acquired, in ms. From the listing's
  // `token_updated_at` (indexer-maxed across owned copies), not from the
  // listing's own order, which is by publication date.
  const acquiredAtByNFTClassId = ref<Record<string, number>>({})
  // Borrowed (non-owned) Plus-reading books, most-recent first. LRU-capped at 20
  // server-side; the only terminal action is "return" (drop). See api-user.ts.
  const plusReadingBookIds = ref<string[]>([])
  const hasFetchedPlusReadingBooks = ref(false)
  let plusReadingBooksPromise: Promise<void> | null = null
  const preLentNFTClassIds = ref<string[]>([])
  const isFetchingPreLentBooks = ref(false)
  // Success-only, and deliberately not persisted: analytics gates the pre-lent
  // impression on it, so a failed fetch must emit nothing rather than report an
  // empty shelf as "nothing was on offer".
  const hasFetchedPreLentBooks = ref(false)
  const persistedWalletAddress = ref<string | null>(null)
  const isFetching = ref(false)
  const hasFetched = ref(false)
  const nextKey = ref<number | undefined>(undefined)
  const lastError = ref<{ statusCode: number, statusMessage: string } | null>(null)
  // Bumped on reset() so in-flight fetches can detect they've been superseded
  // (e.g. by a wallet switch) and skip repopulating just-cleared state.
  let resetGeneration = 0
  // Classes whose token IDs were rebuilt since the last refresh: the first row
  // replaces the persisted list, so copies given away since don't linger.
  let refreshedNFTClassIds = new Set<string>()

  const getTokenIdsByNFTClassId = computed(() => (nftClassId: string) => {
    const normalizedId = nftClassId.toLowerCase()
    return tokenIdsByNFTClassId.value[normalizedId] || []
  })

  const getFirstTokenIdByNFTClassId = computed(() => (nftClassId: string) => {
    return getTokenIdsByNFTClassId.value(nftClassId)[0]
  })

  function getIsBookNFTClass(nftClassId: string) {
    return getNFTClassMetadataByIdFromCache(queryCache, nftClassId)?.['@type'] === 'Book'
  }

  function buildBookshelfItem(nftClassId: string, nftIds: string[]): BookshelfItem {
    const settings = bookSettingsStore.getSettings(nftClassId)
    return {
      nftClassId,
      nftIds,
      acquiredAt: acquiredAtByNFTClassId.value[nftClassId] || 0,
      lastOpenedTime: settings?.lastOpenedTime || 0,
      progress: settings?.progress || 0,
      completedAt: settings?.completedAt,
      didNotFinishAt: settings?.didNotFinishAt,
      archivedAt: settings?.archivedAt,
      totalReadingTimeMs: settings?.totalReadingTimeMs || 0,
      totalTTSListeningTimeMs: settings?.totalTTSListeningTimeMs || 0,
    }
  }

  const items = computed<BookshelfItem[]>(() =>
    nftClassIds.value
      .filter(getIsBookNFTClass)
      .map(nftClassId => buildBookshelfItem(nftClassId, tokenIdsByNFTClassId.value[nftClassId] || [])),
  )

  const ownedNFTClassIdSet = computed(() =>
    new Set(nftClassIds.value.map(id => id.toLowerCase())),
  )

  // Borrowed Plus-reading books are listed via a dedicated endpoint (they live
  // outside the NFT-ownership-driven `items`). Deduped against owned books, and
  // gated on Book metadata so the cover/title can render.
  const plusReadingItems = computed<BookshelfItem[]>(() => {
    return plusReadingBookIds.value
      .filter(nftClassId => !ownedNFTClassIdSet.value.has(nftClassId))
      .filter(getIsBookNFTClass)
      .map(nftClassId => buildBookshelfItem(nftClassId, []))
  })

  // Pre-lent ids excluding owned/borrowed/returned
  const visiblePreLentNFTClassIds = computed<string[]>(() => {
    const borrowedNFTClassIds = new Set(plusReadingBookIds.value)
    return preLentNFTClassIds.value.filter(nftClassId =>
      !ownedNFTClassIdSet.value.has(nftClassId)
      && !borrowedNFTClassIds.has(nftClassId)
      && bookSettingsStore.getSettings(nftClassId)?.preLentReturnedAt == null,
    )
  })

  const preLentItems = computed<BookshelfItem[]>(() =>
    visiblePreLentNFTClassIds.value
      .filter(getIsBookNFTClass)
      .map(nftClassId => buildBookshelfItem(nftClassId, [])),
  )

  function getShelfItemType(nftClassId?: string) {
    if (!nftClassId) return undefined
    const normalizedNFTClassId = nftClassId.toLowerCase()
    if (nftClassIds.value.includes(normalizedNFTClassId)) return 'owned'
    if (plusReadingBookIds.value.includes(normalizedNFTClassId)) return 'borrowed'
    if (preLentNFTClassIds.value.includes(normalizedNFTClassId)) return 'pre_lent'
    return undefined
  }

  // Hydrate aggregated metadata + book settings
  async function hydrateShelfBooks(ids: string[]) {
    await Promise.allSettled([
      ...ids.map(id => ensureNFTClassAggregatedMetadataThroughCache(queryCache, id)),
      // Force-refresh: reading/TTS totals accumulate server-side and would otherwise go stale.
      bookSettingsStore.fetchBatchSettings(ids, { force: true }),
    ])
  }

  async function fetchPlusReadingBooks() {
    if (!hasLoggedIn.value) return
    const generation = resetGeneration
    try {
      const ids = await $fetch('/api/books/plus-reading')
      if (generation !== resetGeneration) return
      plusReadingBookIds.value = ids.map(id => id.toLowerCase())
      hasFetchedPlusReadingBooks.value = true
      if (!plusReadingBookIds.value.length) return
      await hydrateShelfBooks(plusReadingBookIds.value)
    }
    catch (error) {
      console.warn('Failed to fetch plus reading books:', error)
    }
  }

  async function lazyFetchPlusReadingBooks() {
    if (hasFetchedPlusReadingBooks.value) return
    if (!plusReadingBooksPromise) {
      const promise = fetchPlusReadingBooks().finally(() => {
        // A reset may have let a newer fetch take the slot.
        if (plusReadingBooksPromise === promise) plusReadingBooksPromise = null
      })
      plusReadingBooksPromise = promise
    }
    return plusReadingBooksPromise
  }

  async function fetchPreLentBooks() {
    if (!hasLoggedIn.value || isFetchingPreLentBooks.value) return
    const generation = resetGeneration
    const isStale = () => !hasLoggedIn.value || generation !== resetGeneration
    try {
      isFetchingPreLentBooks.value = true
      const ids = await preLentBookSessionAPI.fetchPreLentNFTClassIds()
      if (isStale()) return
      preLentNFTClassIds.value = ids.map(id => id.toLowerCase())
      if (preLentNFTClassIds.value.length) {
        await hydrateShelfBooks(preLentNFTClassIds.value)
        if (isStale()) return
      }
      // Only after hydration, so `preLentItems` is settled when this flips.
      hasFetchedPreLentBooks.value = true
    }
    catch (error) {
      console.warn('Failed to fetch pre-lent books:', error)
    }
    finally {
      isFetchingPreLentBooks.value = false
    }
  }

  async function lazyFetchPreLentBooks() {
    if (hasFetchedPreLentBooks.value) return
    return fetchPreLentBooks()
  }

  async function markPreLentBookReturned(nftClassId: string) {
    const normalizedNFTClassId = nftClassId.toLowerCase()
    preLentNFTClassIds.value = preLentNFTClassIds.value.filter(id => id !== normalizedNFTClassId)
    bookSettingsStore.queueUpdate(normalizedNFTClassId, 'preLentReturnedAt', true)
    await bookSettingsStore.flushBatch(normalizedNFTClassId)
  }

  async function returnBook(nftClassId: string) {
    const normalizedNFTClassId = nftClassId.toLowerCase()
    const promises: Promise<void>[] = []
    if (preLentNFTClassIds.value.includes(normalizedNFTClassId)) {
      promises.push(markPreLentBookReturned(normalizedNFTClassId))
    }
    if (plusReadingBookIds.value.includes(normalizedNFTClassId)) {
      promises.push(removePlusReadingBook(normalizedNFTClassId))
    }
    await Promise.all(promises)
  }

  // "Return" a borrowed book: drop it from the shelf entirely (progress kept).
  async function removePlusReadingBook(nftClassId: string) {
    const normalizedNFTClassId = nftClassId.toLowerCase()
    plusReadingBookIds.value = plusReadingBookIds.value.filter(id => id !== normalizedNFTClassId)
    try {
      await $fetch(`/api/books/plus-reading/${normalizedNFTClassId}`, { method: 'DELETE' })
    }
    catch (error) {
      console.warn('Failed to remove plus reading book:', error)
    }
  }

  // Registers/refreshes a borrow when opened in the reader, moving it to the
  // front (most-recent). Skips the write when it's already the most-recent
  // borrow, so refreshes / format switches that re-mount don't re-POST.
  async function registerPlusReadingOpen(nftClassId: string) {
    const normalizedNFTClassId = nftClassId.toLowerCase()
    if (plusReadingBookIds.value[0] === normalizedNFTClassId) return
    plusReadingBookIds.value = [
      normalizedNFTClassId,
      ...plusReadingBookIds.value.filter(id => id !== normalizedNFTClassId),
    ]
    try {
      await $fetch(`/api/books/plus-reading/${normalizedNFTClassId}`, { method: 'POST' })
    }
    catch (error) {
      console.warn('Failed to register plus reading book:', error)
    }
  }

  async function fetchItems({
    walletAddress,
    isRefresh: shouldRefresh = false,
    limit = 100,
    shouldForceFetchSettings,
  }: {
    walletAddress: string
    isRefresh?: boolean
    limit?: number
    // Force-refetch book settings and overwrite cached metadata even when
    // already cached. Defaults to the resolved refresh flag; the claim poll
    // opts out so repeated polls hydrate newly-delivered books once instead of
    // re-fetching every iteration.
    shouldForceFetchSettings?: boolean
  }) {
    const normalizedWalletAddress = walletAddress?.toLowerCase()
    if (
      normalizedWalletAddress
      && persistedWalletAddress.value
      && persistedWalletAddress.value !== normalizedWalletAddress
    ) {
      reset()
    }

    const isRefresh = shouldRefresh || !hasFetched.value
    if (!walletAddress || isFetching.value || (!isRefresh && !nextKey.value)) {
      return []
    }

    // A forced refresh fetches `nocache`, so overwrite cached settings and
    // metadata with the authoritative response; otherwise first-write-wins
    // (the claim poll opts out — see shouldForceFetchSettings doc above).
    const shouldForceRefreshCache = shouldForceFetchSettings ?? isRefresh

    const generation = resetGeneration
    const isStale = () => generation !== resetGeneration

    try {
      isFetching.value = true
      const key = isRefresh ? undefined : nextKey.value?.toString()
      const res = await fetchTokenBookNFTsByAccount(walletAddress, {
        key,
        nocache: isRefresh,
        limit,
      })
      if (isStale()) return []

      if (isRefresh) refreshedNFTClassIds = new Set()

      // O(1) dedup across the page — otherwise paginated loads hit O(n²).
      const seenNFTClassIds = new Set(nftClassIds.value)
      // Defensive dedup for the chunked settings request below. The listing
      // collapses a class the wallet owns N copies of into a single row, but
      // nothing in the response contract guarantees that.
      const progressFetchNFTClassIds = new Set<string>()
      const fetchedTokenNFTClassIds = new Set<string>()
      res.data.forEach((nftClass) => {
        const nftClassId = nftClass.address.toLowerCase() as `0x${string}`

        if (!seenNFTClassIds.has(nftClassId)) {
          seenNFTClassIds.add(nftClassId)
          nftClassIds.value.push(nftClassId)
        }
        if (nftClass.token_id) {
          fetchedTokenNFTClassIds.add(nftClassId)
          const existing = refreshedNFTClassIds.has(nftClassId)
            ? tokenIdsByNFTClassId.value[nftClassId] ?? []
            : []
          refreshedNFTClassIds.add(nftClassId)
          if (!existing.includes(nftClass.token_id)) {
            tokenIdsByNFTClassId.value[nftClassId] = [...existing, nftClass.token_id]
          }
        }
        else {
          // A row without a token ID says nothing about which copies are held.
          tokenIdsByNFTClassId.value[nftClassId] ??= []
        }

        // Skipped when absent or unparsable so a not-yet-backfilled row can't
        // wipe a value in persisted state or one an earlier page already
        // recorded. Kept at the max to stay the latest acquisition even if the
        // response repeats a class across rows or pages.
        if (nftClass.token_updated_at) {
          const acquiredAt = new Date(nftClass.token_updated_at).getTime()
          if (Number.isFinite(acquiredAt)) {
            acquiredAtByNFTClassId.value[nftClassId] = Math.max(
              acquiredAt,
              acquiredAtByNFTClassId.value[nftClassId] || 0,
            )
          }
        }

        if (nftClass.metadata && (shouldForceRefreshCache || !getNFTClassMetadataByIdFromCache(queryCache, nftClassId))) {
          setNFTClassData(queryCache, nftClassId, { metadata: nftClass.metadata })
        }

        progressFetchNFTClassIds.add(nftClassId)
      })

      await bookSettingsStore.fetchBatchSettings(Array.from(progressFetchNFTClassIds), { force: shouldForceRefreshCache })
      if (isStale()) return []

      nextKey.value = getIndexerNextKey(res, limit)
      persistedWalletAddress.value = normalizedWalletAddress ?? null
      lastError.value = null
      return Array.from(fetchedTokenNFTClassIds)
    }
    catch (error) {
      if (isStale()) return []
      const statusCode = getErrorStatusCode(error)
      if (statusCode === 404) {
        // NOTE: For a new wallet address, the API will return 404
        nextKey.value = undefined
        persistedWalletAddress.value = normalizedWalletAddress ?? null
        lastError.value = null
        return []
      }
      console.warn('Failed to fetch bookshelf items:', error)
      lastError.value = { statusCode: statusCode ?? 0, statusMessage: getErrorMessage(error) }
      return []
    }
    finally {
      if (!isStale()) {
        isFetching.value = false
        hasFetched.value = true
      }
    }
  }

  async function fetchAllItems({
    walletAddress,
    isRefresh = false,
  }: {
    walletAddress: string
    isRefresh?: boolean
  }) {
    await fetchItems({ walletAddress, isRefresh })
    // Track visited cursors so a misbehaving indexer cursor that cycles
    // (A→B→A) can't loop forever — the exact-repeat check alone misses cycles.
    const visitedKeys = new Set<number>()
    while (nextKey.value) {
      if (visitedKeys.has(nextKey.value)) {
        break
      }
      visitedKeys.add(nextKey.value)
      await fetchItems({ walletAddress })
    }
  }

  async function fetchNFTByNFTClassIdAndOwnerWalletAddressThroughContract(
    nftClassId: string,
    ownerWalletAddress: string,
    { isRefresh = false, signal }: { isRefresh?: boolean, signal?: AbortSignal } = {},
  ) {
    if (signal?.aborted) return false
    const normalizedNFTClassId = nftClassId.toLowerCase()

    const hasNFTClass = nftClassIds.value.includes(normalizedNFTClassId)
    const existingTokenIds = tokenIdsByNFTClassId.value[normalizedNFTClassId]
    const existingMetadata = getNFTClassMetadataByIdFromCache(queryCache, normalizedNFTClassId)

    if (!isRefresh && hasNFTClass && existingTokenIds?.length && existingMetadata) {
      return false
    }

    const generation = resetGeneration
    // A reset or aborted caller means the copy belongs to an expired wallet or polling run.
    const isStale = () => generation !== resetGeneration || !!signal?.aborted
    const nftBalance = await likeNFTClassContract.fetchNFTBalanceOf(nftClassId, ownerWalletAddress)
    if (!nftBalance || isStale()) return false

    const tokenId = await likeNFTClassContract.fetchNFTIdByNFTClassIdAndWalletAddressAndIndex(nftClassId, ownerWalletAddress, 0)
    if (isStale()) return false

    let nftClassMetadata = existingMetadata
    if (!nftClassMetadata || isRefresh) {
      nftClassMetadata = await likeNFTClassContract.fetchNFTClassMetadataById(nftClassId)
      if (isStale()) return false
      if (nftClassMetadata) {
        setNFTClassData(queryCache, normalizedNFTClassId, { metadata: nftClassMetadata })
      }
    }
    if (isStale()) return false

    if (nftClassMetadata) {
      if (!nftClassIds.value.includes(normalizedNFTClassId)) {
        nftClassIds.value.push(normalizedNFTClassId)
      }

      if (tokenId) {
        tokenIdsByNFTClassId.value[normalizedNFTClassId] = [tokenId]
        return true
      }
    }
    return false
  }

  // Drops a copy the book file was refused for, e.g. one given away since the
  // last refresh, and returns another held copy, asking the contract if none is left.
  async function replaceStaleTokenId(nftClassId: string, staleTokenId: string, ownerWalletAddress: string) {
    const normalizedNFTClassId = nftClassId.toLowerCase()
    const generation = resetGeneration
    const remainingTokenIds = getTokenIdsByNFTClassId.value(normalizedNFTClassId)
      .filter(id => id !== staleTokenId)
    tokenIdsByNFTClassId.value[normalizedNFTClassId] = remainingTokenIds
    if (!remainingTokenIds.length) {
      await fetchNFTByNFTClassIdAndOwnerWalletAddressThroughContract(normalizedNFTClassId, ownerWalletAddress)
      if (generation !== resetGeneration) return undefined
    }
    return getFirstTokenIdByNFTClassId.value(normalizedNFTClassId)
  }

  function updateProgress(nftClassId: string, progress: number, lastOpenedTime: number) {
    const normalizedNFTClassId = nftClassId.toLowerCase()
    bookSettingsStore.queueUpdate(normalizedNFTClassId, 'progress', progress)
    bookSettingsStore.queueUpdate(normalizedNFTClassId, 'lastOpenedTime', lastOpenedTime)
  }

  function markBookAsFinished(nftClassId: string) {
    const normalizedNFTClassId = nftClassId.toLowerCase()
    bookSettingsStore.queueUpdate(normalizedNFTClassId, 'completedAt', true)
    bookSettingsStore.queueUpdate(normalizedNFTClassId, 'didNotFinishAt', null)
  }

  function markBookAsDidNotFinish(nftClassId: string) {
    const normalizedNFTClassId = nftClassId.toLowerCase()
    bookSettingsStore.queueUpdate(normalizedNFTClassId, 'didNotFinishAt', true)
    bookSettingsStore.queueUpdate(normalizedNFTClassId, 'completedAt', null)
  }

  function markBookAsReading(nftClassId: string) {
    const normalizedNFTClassId = nftClassId.toLowerCase()
    bookSettingsStore.queueUpdate(normalizedNFTClassId, 'completedAt', null)
    bookSettingsStore.queueUpdate(normalizedNFTClassId, 'didNotFinishAt', null)
  }

  function archiveBook(nftClassId: string) {
    const normalizedNFTClassId = nftClassId.toLowerCase()
    bookSettingsStore.queueUpdate(normalizedNFTClassId, 'archivedAt', true)
  }

  function unarchiveBook(nftClassId: string) {
    const normalizedNFTClassId = nftClassId.toLowerCase()
    bookSettingsStore.queueUpdate(normalizedNFTClassId, 'archivedAt', null)
  }

  function reset() {
    resetGeneration += 1
    refreshedNFTClassIds = new Set()
    isFetching.value = false
    hasFetched.value = false
    nftClassIds.value = []
    tokenIdsByNFTClassId.value = {}
    acquiredAtByNFTClassId.value = {}
    plusReadingBookIds.value = []
    hasFetchedPlusReadingBooks.value = false
    plusReadingBooksPromise = null
    preLentNFTClassIds.value = []
    isFetchingPreLentBooks.value = false
    hasFetchedPreLentBooks.value = false
    nextKey.value = undefined
    persistedWalletAddress.value = null
    lastError.value = null
  }

  watch(hasLoggedIn, (value, oldValue) => {
    // NOTE: Reset the store when user logs out
    if (oldValue && !value) {
      reset()
    }
  })

  return {
    // Must be returned so Pinia exposes them on $state for persist.pick.
    nftClassIds,
    tokenIdsByNFTClassId,
    acquiredAtByNFTClassId,
    plusReadingBookIds,
    persistedWalletAddress,

    isFetching,
    hasFetched,
    nextKey,
    lastError,

    items,
    plusReadingItems,

    isFetchingPreLentBooks,
    hasFetchedPreLentBooks,
    preLentNFTClassIds,
    visiblePreLentNFTClassIds,
    preLentItems,
    getShelfItemType,

    fetchItems,
    fetchAllItems,
    fetchPlusReadingBooks,
    lazyFetchPlusReadingBooks,
    fetchPreLentBooks,
    lazyFetchPreLentBooks,
    returnBook,
    getTokenIdsByNFTClassId,
    getFirstTokenIdByNFTClassId,
    fetchNFTByNFTClassIdAndOwnerWalletAddressThroughContract,
    replaceStaleTokenId,
    updateProgress,
    markBookAsFinished,
    markBookAsDidNotFinish,
    markBookAsReading,
    removePlusReadingBook,
    registerPlusReadingOpen,
    archiveBook,
    unarchiveBook,
    reset,
  }
}, {
  persist: {
    pick: ['nftClassIds', 'tokenIdsByNFTClassId', 'acquiredAtByNFTClassId', 'plusReadingBookIds', 'preLentNFTClassIds', 'persistedWalletAddress'],
  },
})
