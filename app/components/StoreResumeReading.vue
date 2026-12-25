<template>
  <section
    v-if="resumeItems.length"
    ref="resumeReading"
    class="section-container pt-6"
  >
    <h2
      class="mb-3 text-lg font-bold text-highlighted"
      v-text="$t('store_resume_reading_title')"
    />
    <ul
      :class="[
        'flex tablet:grid tablet:grid-cols-3',
        'gap-3',
        'max-tablet:-mx-4 max-tablet:px-4',
        'max-tablet:overflow-x-auto hide-scrollbar',
      ]"
    >
      <StoreResumeReadingItem
        v-for="(item, index) in resumeItems"
        :key="item.nftClassId"
        class="max-tablet:w-72 max-tablet:only:w-full max-tablet:shrink-0"
        :nft-class-id="item.nftClassId"
        :nft-id="item.nftIds[0]"
        :progress="item.progress"
        @open="handleItemOpen(item, index)"
      />
    </ul>
  </section>
</template>

<script setup lang="ts">
const RESUME_READING_LIMIT = 3

const { user } = useUserSession()
const bookshelfStore = useBookshelfStore()
const { getPlusReadingItemAccess } = usePlusReadingItemAccess()

const walletAddress = computed(() => user.value?.evmWallet)

const resumeItems = computed(() => {
  // The persisted shelf may still be another account's until the fetch below resets it.
  const shelfWalletAddress = bookshelfStore.persistedWalletAddress
  if (shelfWalletAddress && shelfWalletAddress !== walletAddress.value?.toLowerCase()) return []
  return getResumeReadingItems([
    ...bookshelfStore.items,
    ...bookshelfStore.plusReadingItems.filter(item => getPlusReadingItemAccess(item.nftClassId).isAccessible),
    ...bookshelfStore.preLentItems,
  ], RESUME_READING_LIMIT)
})

function loadShelf() {
  if (!walletAddress.value) return
  // First: it resets a shelf persisted for another wallet, which the lazy fetches depend on.
  bookshelfStore.fetchAllItems({ walletAddress: walletAddress.value })
  bookshelfStore.lazyFetchPlusReadingBooks()
  bookshelfStore.lazyFetchPreLentBooks()
}

// The persisted shelf renders first; this brings in books read on other devices.
// Deferred to idle, so it does not compete with the store listing.
onNuxtReady(loadShelf)
watch(walletAddress, () => {
  // Drops the previous account's pending requests, which would otherwise block this load.
  bookshelfStore.reset()
  loadShelf()
})

const { hasBeenVisible } = useVisibility('resumeReading')
whenever(hasBeenVisible, () => {
  useLogEvent('store_resume_reading_impression', { book_count: resumeItems.value.length })
}, { once: true })

function handleItemOpen(item: typeof resumeItems.value[number], index: number) {
  useLogEvent('store_resume_reading_click', {
    nft_class_id: item.nftClassId,
    shelf_item_type: bookshelfStore.getShelfItemType(item.nftClassId),
    index,
    progress: Math.round(item.progress * 100),
  })
}
</script>
