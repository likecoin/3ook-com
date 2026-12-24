<template>
  <nav
    v-if="chips.length > 1"
    :aria-label="$t('store_category_genre_nav_label')"
  >
    <ul class="flex flex-wrap max-phone:gap-1 gap-2">
      <li
        v-for="chip in chips"
        :key="chip.id"
      >
        <PillButton
          :label="chip.label"
          :to="chip.to"
          :is-active="activeTagId === chip.id"
          size="sm"
          @click="handleClick(chip.id)"
        />
      </li>
    </ul>
  </nav>
</template>

<script setup lang="ts">
import type { BookCategoryGroup } from '~~/shared/constants/book-categories'
import { getGenreSlug } from '~~/shared/utils/book-category'

const props = defineProps<{
  group: BookCategoryGroup
  // The category's own CMS shelves, listed after its genres.
  shelves: { id: string, label: string }[]
  activeTagId: string
  listingRouteName: string
}>()

const { t: $t } = useI18n()
const localeRoute = useLocaleRoute()
const route = useRoute()
const isLibrary = props.listingRouteName === 'library'
const { getGenreName, getBrowsableGenres } = useBookCategoryBrowse()
const { data: counts, error: countsError } = useBookCategoryCounts(isLibrary)

// Routes resolve here once, so moving between chips only flips their variant.
const chips = computed(() => [
  { id: props.group.slug, label: $t('store_category_all_genres') },
  ...getBrowsableGenres(props.group, counts.value ?? {})
    .map(genre => ({ id: getGenreSlug(genre), label: getGenreName(genre) })),
  // Held back until the genres are known, which would otherwise push them along.
  ...(counts.value || countsError.value ? props.shelves : []),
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
