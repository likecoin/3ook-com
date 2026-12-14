<template>
  <nav
    v-if="isVisible"
    class="w-full mb-8"
    :aria-label="$t('store_category_directory_title')"
  >
    <div class="flex items-center justify-between mb-3">
      <h2
        class="text-lg font-bold text-highlighted"
        v-text="$t('store_category_directory_title')"
      />
      <UButton
        :label="$t('store_category_all')"
        :to="getCategoryRoute({ query: STRIP_LINK_QUERY })"
        trailing-icon="i-material-symbols-arrow-forward-rounded"
        variant="link"
        color="neutral"
        @click="handleClick('all', -1)"
      />
    </div>
    <ul class="flex gap-2 overflow-x-auto scrollbar-none pb-1">
      <li
        v-for="(group, index) in stripGroups"
        :key="group.slug"
        class="shrink-0"
      >
        <NuxtLink
          class="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-elevated hover:bg-accented transition-colors"
          :to="getCategoryRoute({ group, query: STRIP_LINK_QUERY })"
          @click="handleClick(group.slug, index)"
        >
          <UIcon
            :name="BOOK_CATEGORY_GROUP_ICONS[group.slug]"
            class="size-5 text-theme-cyan"
          />
          <span
            class="font-medium text-highlighted whitespace-nowrap"
            v-text="getGroupName(group)"
          />
          <span
            v-if="getGroupCount(group, counts)"
            class="text-xs text-muted"
            v-text="getGroupCount(group, counts)"
          />
        </NuxtLink>
      </li>
    </ul>
  </nav>
</template>

<script setup lang="ts">
import { useTimeout, whenever } from '@vueuse/core'

// Only mounted for visitors eligible to see it (web, store tab, default listing),
// so reading the flag here is what enrols them in the experiment.
const EXPERIMENT_KEY = 'store-category-strip'
const TEST_VARIANT = 'test'
const STRIP_GROUP_COUNT = 8
const FLAG_FALLBACK_TIMEOUT_MS = 1500
const STRIP_LINK_QUERY = { ll_medium: 'category-strip', ll_source: 'store' }

const { t: $t } = useI18n()
const { groups, getGroupName, getGroupCount, getCategoryRoute } = useBookCategoryBrowse()
const { data: counts } = useBookCategoryCounts()

const stripGroups = groups.slice(0, STRIP_GROUP_COUNT)

const categoryStripABTest = useABTest({ experimentKey: EXPERIMENT_KEY })
// Latch the first decision, falling back to control when PostHog never answers,
// so the strip can't pop in under a reader who has started scrolling.
const hasFlagTimedOut = useTimeout(FLAG_FALLBACK_TIMEOUT_MS)
const resolvedVariant = ref<string | null>(null)
whenever(
  () => categoryStripABTest.variant.value ?? (hasFlagTimedOut.value ? 'control' : null),
  (variant) => { resolvedVariant.value = variant },
  { once: true },
)
const isVisible = computed(() => resolvedVariant.value === TEST_VARIANT)

whenever(isVisible, () => useLogEvent('store_category_strip_view'), { once: true })

function handleClick(group: string, position: number) {
  useLogEvent('store_category_strip_click', { group, position })
}
</script>
