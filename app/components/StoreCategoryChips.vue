<template>
  <nav
    v-if="chips.length > 1"
    :aria-label="$t('store_category_genre_nav_label')"
  >
    <ul class="flex flex-wrap gap-2">
      <li
        v-for="chip in chips"
        :key="chip.id"
      >
        <UButton
          :label="chip.label"
          :to="chip.to"
          size="sm"
          :variant="activeTagId === chip.id ? 'solid' : 'subtle'"
          color="neutral"
          :ui="{ base: 'rounded-full' }"
          @click="handleClick(chip.id)"
        />
      </li>
    </ul>
  </nav>
</template>

<script setup lang="ts">
import { getGenreSlug, type BookCategoryGroup } from '~~/shared/constants/book-categories'

const props = defineProps<{
  group: BookCategoryGroup
  // The category's own CMS shelves, listed before its genres.
  shelves: { id: string, label: string }[]
  activeTagId: string
  listingRouteName: string
}>()

const { t: $t } = useI18n()
const localeRoute = useLocaleRoute()
const route = useRoute()
const isLibrary = props.listingRouteName === 'library'
const { getGenreName, getBrowsableGenres } = useBookCategoryBrowse()
const { data: counts } = useBookCategoryCounts(isLibrary)

// Routes resolve here once, so moving between chips only flips their variant.
const chips = computed(() => [
  { id: props.group.slug, label: $t('store_category_all_genres') },
  ...props.shelves,
  ...getBrowsableGenres(props.group, counts.value)
    .map(genre => ({ id: getGenreSlug(genre), label: getGenreName(genre) })),
].map(chip => ({
  ...chip,
  to: localeRoute({ name: props.listingRouteName, params: { tagId: chip.id }, query: { ...route.query } }),
})))

function handleClick(tagId: string) {
  useLogEvent('store_category_genre_click', {
    group: props.group.slug,
    tag_id: tagId,
    is_library: isLibrary,
  })
}
</script>
