<template>
  <li>
    <!-- The reader bundle is heavy, so prefetch it on intent rather than on sight. -->
    <NuxtLink
      :class="[
        'flex items-center gap-3',
        'h-full p-3',
        'bg-default hover:bg-elevated',
        'border border-default rounded-xl',
        'transition-colors',
      ]"
      :to="bookRoute"
      prefetch-on="interaction"
      @click="emit('open')"
    >
      <BookCover
        class="w-12 shrink-0 aspect-auto"
        :src="bookCoverSrc"
        :alt="bookInfo.name.value"
        is-vertical-center
      />
      <div class="grow min-w-0">
        <p
          class="text-sm text-highlighted font-semibold line-clamp-2"
          v-text="bookInfo.name.value"
        />
        <div class="flex items-center gap-2 mt-2">
          <div
            class="grow h-1 rounded-full overflow-hidden bg-accented"
            role="progressbar"
            :aria-label="$t('bookshelf_item_reading_progress_label', { percentage: progressPercentage })"
            :aria-valuenow="progressPercentage"
            aria-valuemin="0"
            aria-valuemax="100"
          >
            <div
              class="h-full bg-inverted rounded-full"
              :style="{ width: `${progressPercentage}%` }"
            />
          </div>
          <span
            class="text-xs text-muted"
            aria-hidden="true"
            v-text="`${progressPercentage}%`"
          />
        </div>
      </div>
    </NuxtLink>
  </li>
</template>

<script setup lang="ts">
const props = defineProps<{
  nftClassId: string
  nftId?: string
  progress: number
}>()

const emit = defineEmits<{
  open: []
}>()

const queryCache = useQueryCache()
const bookInfo = useBookInfo({ nftClassId: props.nftClassId })
const { getResizedImageURL } = useImageResize()

const bookCoverSrc = computed(() => getResizedImageURL(bookInfo.coverSrc.value, { size: 300 }))
const progressPercentage = computed(() => Math.round(props.progress * 100))

// A book without a readable file has no reader route.
const bookRoute = computed(() => (
  bookInfo.getReaderRoute.value({ nftId: props.nftId }) || bookInfo.productPageRoute.value
))

// The indexer listing lacks staff-corrected titles, which only the store listing holds.
ensureNFTClassAggregatedMetadataThroughCache(queryCache, props.nftClassId).catch(() => {
  console.warn(`Failed to fetch aggregated metadata for the NFT class [${props.nftClassId}]`)
})
</script>
