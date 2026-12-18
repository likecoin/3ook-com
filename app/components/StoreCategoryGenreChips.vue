<template>
  <nav
    v-if="genres.length > 0"
    :aria-label="$t('store_category_genre_nav_label')"
  >
    <ul class="flex flex-wrap gap-2">
      <li>
        <UButton
          :label="$t('store_category_all_genres')"
          :to="getTagRoute(group.slug)"
          size="sm"
          :variant="categoryTag.kind === 'group' ? 'solid' : 'subtle'"
          color="neutral"
          :ui="{ base: 'rounded-full' }"
          @click="handleClick(group.slug)"
        />
      </li>
      <li
        v-for="genre in genres"
        :key="genre"
      >
        <UButton
          :label="getGenreName(genre)"
          :to="getTagRoute(getGenreSlug(genre))"
          size="sm"
          :variant="categoryTag.kind === 'genre' && categoryTag.genre === genre ? 'solid' : 'subtle'"
          color="neutral"
          :ui="{ base: 'rounded-full' }"
          @click="handleClick(getGenreSlug(genre))"
        />
      </li>
    </ul>
  </nav>
</template>

<script setup lang="ts">
import { getGenreSlug, type BookCategoryTag } from '~~/shared/constants/book-categories'

const props = defineProps<{
  categoryTag: Exclude<BookCategoryTag, { kind: 'other' }>
  listingRouteName: string
}>()

const { t: $t } = useI18n()
const localeRoute = useLocaleRoute()
const route = useRoute()
const { getGenreName, getBrowsableGenres } = useBookCategoryBrowse()
const { data: counts } = useBookCategoryCounts(props.listingRouteName === 'library')

const group = computed(() => props.categoryTag.group)
const genres = computed(() => getBrowsableGenres(group.value, counts.value))

function getTagRoute(tagId: string) {
  return localeRoute({
    name: props.listingRouteName,
    params: { tagId },
    query: { ...route.query },
  })
}

function handleClick(tagId: string) {
  useLogEvent('store_category_genre_click', {
    group: group.value.slug,
    tag_id: tagId,
    is_library: props.listingRouteName === 'library',
  })
}
</script>
