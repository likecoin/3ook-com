import { FetchError } from 'ofetch'

export const useBookListStore = defineStore('book-list', () => {
  const itemsMap = ref<Map<string, BookListItem>>(new Map<string, BookListItem>())
  const isLoading = ref(false)

  const items = computed(() => [...itemsMap.value.values()])
  const count = computed(() => itemsMap.value.size)

  async function loadItems() {
    isLoading.value = true
    try {
      const response = await apiFetch<{ items: BookListItem[] }>('/book-list/all')

      itemsMap.value.clear()
      response.items.forEach((item: BookListItem) => {
        const itemId = getBookListItemId(item.nftClassId, item.priceIndex)
        itemsMap.value.set(itemId, item)
      })
      listRevision += 1
    }
    catch (error) {
      console.error('[book-list store] Failed to load book list items', error)
      throw error
    }
    finally {
      isLoading.value = false
    }
  }

  // Bumped whenever an item is added or removed here,
  // and for every item when the whole list is loaded or cleared.
  // A read that was in flight across one is stale, and the cache holds the newer answer.
  const itemRevisions = new Map<string, number>()
  let listRevision = 0
  const getItemRevision = (itemId: string) => listRevision + (itemRevisions.get(itemId) ?? 0)
  const bumpItemRevision = (itemId: string) => itemRevisions.set(itemId, (itemRevisions.get(itemId) ?? 0) + 1)

  async function checkItemExists(nftClassId: string, priceIndex: number): Promise<boolean> {
    const itemId = getBookListItemId(nftClassId, priceIndex)

    // Check if we already have this item in our cache
    if (itemsMap.value.has(itemId)) {
      return true
    }

    const revision = getItemRevision(itemId)
    const getIsStale = () => revision !== getItemRevision(itemId)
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

    const item = await $fetch<BookListItem>('/api/book-list', {
      method: 'POST',
      body: {
        nftClassId,
        priceIndex,
      },
    })

    // Add to local state after successful API call
    itemsMap.value.set(itemId, item)
    bumpItemRevision(itemId)
  }

  async function deleteItem(nftClassId: string, priceIndex: number) {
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

    // Remove from local state after successful API call
    const itemId = getBookListItemId(nftClassId, priceIndex)
    itemsMap.value.delete(itemId)
    bumpItemRevision(itemId)
  }

  // Repeated taps on the same item share one DELETE request.
  const pendingRemovals = new Map<string, Promise<void>>()

  function removeItem(nftClassId: string, priceIndex: number) {
    const itemId = getBookListItemId(nftClassId, priceIndex)
    let removal = pendingRemovals.get(itemId)
    if (!removal) {
      removal = deleteItem(nftClassId, priceIndex)
        .finally(() => pendingRemovals.delete(itemId))
      pendingRemovals.set(itemId, removal)
    }
    return removal
  }

  function clearItems() {
    itemsMap.value.clear()
    listRevision += 1
  }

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
