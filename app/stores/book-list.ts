import { FetchError } from 'ofetch'

export const useBookListStore = defineStore('book-list', () => {
  const itemsMap = ref<Map<string, BookListItem>>(new Map<string, BookListItem>())
  const isLoading = ref(false)

  const items = computed(() => [...itemsMap.value.values()])
  const count = computed(() => itemsMap.value.size)

  // Responses can land out of order, so the cache takes each answer by when it was asked:
  // a read gets the sequence it started at, and an add or removal the one it finished at,
  // as its outcome is the newest truth then.
  let requestSequence = 0
  // Sequence of the answer the cache holds, for the whole list and for single items.
  let listSequence = 0
  const itemSequences = new Map<string, number>()
  const getItemSequence = (itemId: string) => itemSequences.get(itemId) ?? 0
  // Bumped when the account changes; an add or removal that outlives its account
  // then leaves the next account's cache alone.
  let sessionGeneration = 0

  async function loadItems() {
    isLoading.value = true
    const sequence = ++requestSequence
    try {
      const response = await apiFetch<{ items: BookListItem[] }>('/book-list/all')
      // A newer list load or a clear already answered.
      if (sequence < listSequence) return

      const loadedItems = new Map<string, BookListItem>()
      response.items.forEach((item: BookListItem) => {
        loadedItems.set(getBookListItemId(item.nftClassId, item.priceIndex), item)
      })
      // Items answered after this load was asked keep what the cache says of them.
      itemSequences.forEach((itemSequence, itemId) => {
        if (itemSequence < sequence) return
        const cachedItem = itemsMap.value.get(itemId)
        if (cachedItem) loadedItems.set(itemId, cachedItem)
        else loadedItems.delete(itemId)
      })
      itemsMap.value = loadedItems
      listSequence = sequence
    }
    catch (error) {
      console.error('[book-list store] Failed to load book list items', error)
      throw error
    }
    finally {
      isLoading.value = false
    }
  }

  async function checkItemExists(nftClassId: string, priceIndex: number): Promise<boolean> {
    const itemId = getBookListItemId(nftClassId, priceIndex)

    // Check if we already have this item in our cache
    if (itemsMap.value.has(itemId)) {
      return true
    }

    const sequence = ++requestSequence
    // An add, removal, list load or clear asked later has already answered.
    const getIsStale = () => getItemSequence(itemId) > sequence || listSequence > sequence
    try {
      const item = await $fetch<BookListItem>('/api/book-list', {
        query: {
          nft_class_id: nftClassId,
          price_index: priceIndex,
        },
      })
      if (getIsStale()) return itemsMap.value.has(itemId)

      // Cache the result in itemsMap
      itemsMap.value.set(itemId, item)
      itemSequences.set(itemId, sequence)
      return true
    }
    catch (error) {
      if (getIsStale()) return itemsMap.value.has(itemId)
      if (
        error
        && typeof error === 'object'
        && 'statusCode' in error
        && error.statusCode === 404
      ) {
        // An overlapping older check may have cached it meanwhile.
        itemsMap.value.delete(itemId)
        itemSequences.set(itemId, sequence)
        return false
      }
      console.error('[book-list store] Failed to check book list item', error)
      throw error
    }
  }

  async function addItem(nftClassId: string, priceIndex: number) {
    const itemId = getBookListItemId(nftClassId, priceIndex)
    const existingItem = itemsMap.value.get(itemId)
    if (existingItem) return

    const generation = sessionGeneration
    const item = await $fetch<BookListItem>('/api/book-list', {
      method: 'POST',
      body: {
        nftClassId,
        priceIndex,
      },
    })
    if (generation !== sessionGeneration) return

    // Add to local state after successful API call
    itemsMap.value.set(itemId, item)
    itemSequences.set(itemId, ++requestSequence)
  }

  async function deleteItem(nftClassId: string, priceIndex: number) {
    const generation = sessionGeneration
    await $fetch('/api/book-list', {
      method: 'DELETE',
      body: {
        nftClassId,
        priceIndex,
      },
    }).catch((error) => {
      // A 404 means the item is already gone, e.g. removed by a double tap.
      if (!(error instanceof FetchError && error.statusCode === 404)) throw error
    })
    if (generation !== sessionGeneration) return

    // Remove from local state after successful API call
    const itemId = getBookListItemId(nftClassId, priceIndex)
    itemsMap.value.delete(itemId)
    itemSequences.set(itemId, ++requestSequence)
  }

  // Repeated taps on the same item share one DELETE request.
  const pendingRemovals = new Map<string, Promise<void>>()

  function removeItem(nftClassId: string, priceIndex: number) {
    const itemId = getBookListItemId(nftClassId, priceIndex)
    let removal = pendingRemovals.get(itemId)
    if (!removal) {
      const ownRemoval = deleteItem(nftClassId, priceIndex)
        .finally(() => {
          // The next account may have a removal of its own under this id by now.
          if (pendingRemovals.get(itemId) === ownRemoval) pendingRemovals.delete(itemId)
        })
      removal = ownRemoval
      pendingRemovals.set(itemId, removal)
    }
    return removal
  }

  function clearItems() {
    itemsMap.value.clear()
    itemSequences.clear()
    listSequence = ++requestSequence
  }

  // The list belongs to the account. Clearing in the same tick as the change
  // also turns away the requests the previous account still has in flight.
  const { user } = useUserSession()
  watch(() => user.value?.evmWallet, () => {
    sessionGeneration += 1
    pendingRemovals.clear()
    clearItems()
  }, { flush: 'sync' })

  return {
    items,
    count,
    isLoading,

    addItem,
    removeItem,
    loadItems,
    clearItems,
    checkItemExists,
  }
})
