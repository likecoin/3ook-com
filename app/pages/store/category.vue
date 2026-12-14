<template>
  <main class="section-container flex flex-col grow pt-6 pb-16">
    <nav
      v-if="group"
      class="mb-3"
      :aria-label="$t('store_category_breadcrumb_label')"
    >
      <UBreadcrumb :items="breadcrumbItems" />
    </nav>

    <header class="mb-8">
      <h1
        class="text-3xl tablet:text-4xl font-bold text-highlighted"
        v-text="pageHeading"
      />
      <p
        class="mt-2 text-muted"
        v-text="pageDescription"
      />
    </header>

    <!-- Directory -->
    <ul
      v-if="!group"
      class="grid grid-cols-1 tablet:grid-cols-2 laptop:grid-cols-3 gap-4"
    >
      <li
        v-for="item in groups"
        :key="item.slug"
        class="flex flex-col gap-3 p-5 rounded-xl bg-elevated"
      >
        <NuxtLink
          class="flex items-center gap-3 group"
          :to="getCategoryRoute({ group: item, isLibrary: isLibraryTab })"
          @click="handleCategoryClick(item.slug)"
        >
          <UIcon
            :name="BOOK_CATEGORY_GROUP_ICONS[item.slug]"
            class="shrink-0 size-7 text-theme-cyan"
          />
          <span
            class="grow text-lg font-bold text-highlighted group-hover:underline"
            v-text="getGroupName(item)"
          />
          <span
            v-if="isCountVisible && getGroupCount(item, counts)"
            class="shrink-0 text-sm text-muted"
            v-text="$t('store_category_book_count', { count: getGroupCount(item, counts) })"
          />
        </NuxtLink>

        <ul
          v-if="getLinkedGenres(item).length > 1"
          class="flex flex-wrap gap-2"
        >
          <li
            v-for="itemGenre in getLinkedGenres(item)"
            :key="itemGenre"
          >
            <UButton
              :label="getGenreName(itemGenre)"
              :to="getCategoryRoute({ group: item, genre: itemGenre, isLibrary: isLibraryTab })"
              size="sm"
              variant="subtle"
              color="neutral"
              :ui="{ base: 'rounded-full' }"
              @click="handleCategoryClick(item.slug, itemGenre)"
            />
          </li>
        </ul>
      </li>
    </ul>

    <!-- Group or genre listing -->
    <template v-else>
      <ul
        v-if="linkedGenres.length > 1"
        class="flex flex-wrap gap-2 mb-8"
      >
        <li>
          <UButton
            :label="$t('store_category_all_genres')"
            :to="getCategoryRoute({ group, isLibrary: isLibraryTab })"
            size="sm"
            :variant="genre ? 'subtle' : 'solid'"
            color="neutral"
            :ui="{ base: 'rounded-full' }"
          />
        </li>
        <li
          v-for="itemGenre in linkedGenres"
          :key="itemGenre"
        >
          <UButton
            :label="getGenreName(itemGenre)"
            :to="getCategoryRoute({ group, genre: itemGenre, isLibrary: isLibraryTab })"
            size="sm"
            :variant="itemGenre === genre ? 'solid' : 'subtle'"
            color="neutral"
            :ui="{ base: 'rounded-full' }"
            @click="handleCategoryClick(group.slug, itemGenre)"
          />
        </li>
      </ul>

      <BookstoreGridSkeleton v-if="isFirstPageLoading" />

      <ul
        v-else-if="visibleItems.length"
        :class="gridClasses"
      >
        <BookstoreItem
          v-for="(item, index) in visibleItems"
          :id="item.classId"
          :key="item.classId"
          :nft-class-id="item.classId"
          :book-name="item.title"
          :book-cover-src="item.imageUrl"
          :price="item.minPrice"
          :price-override="item.minPriceInDecimalByCurrency"
          :lazy="index >= columnMax"
          :priority="index < columnMax"
          :ll-medium="itemLLMedium"
          :ll-source="CATEGORY_LL_SOURCE"
          :should-show-plus-reading-icon="!isLibraryTab"
          :is-library="isLibraryTab"
          @open="handleBookOpen($event, index)"
        />
      </ul>

      <p
        v-else
        class="py-16 text-center text-muted"
        v-text="$t('store_category_empty')"
      />

      <div
        v-if="hasMoreItems"
        class="flex justify-center pt-12"
      >
        <UButton
          :label="$t('store_load_more_button')"
          :loading="isLoadingMore"
          variant="outline"
          @click="loadMoreItems"
        />
      </div>
    </template>
  </main>
</template>

<script setup lang="ts">
import {
  getBookCategoryGroupBySlug,
  getGenreBySlug,
  getGenreSlug,
  type BookCategoryGroup,
} from '~~/shared/constants/book-categories'
import { getStoreCategoryRouteName } from '~~/shared/constants/store-routes'

const CATEGORY_VIEW_COUNT_KEY = '3ook_category_view_count'

definePageMeta({
  middleware: [
    (to) => {
      const group = getBookCategoryGroupBySlug(String(to.params.group || ''))
      if (to.params.group && !group) {
        return abortNavigation(createError({ statusCode: 404, statusMessage: 'CATEGORY_NOT_FOUND' }))
      }
      const genreSlug = String(to.params.genre || '')
      if (!group || !genreSlug) return
      if (!getGenreBySlug(group, genreSlug)) {
        return abortNavigation(createError({ statusCode: 404, statusMessage: 'CATEGORY_NOT_FOUND' }))
      }
      // A genre named like its group (fiction/fiction) is that group's own page.
      if (genreSlug === group.slug) {
        return navigateTo({ name: to.name, params: { ...to.params, genre: '' }, query: to.query }, { redirectCode: 301 })
      }
    },
  ],
})

const { t: $t } = useI18n()
const route = useRoute()
const localeRoute = useLocaleRoute()
const runtimeConfig = useRuntimeConfig()
const getRouteBaseNameString = useRouteBaseNameString()
const queryCache = useQueryCache()
const isAdultContentEnabled = useAdultContentSetting()
const { getIsRegionRestricted } = useBookRegionGate()
const { handleError } = useErrorHandler()
const {
  groups,
  getGroupName,
  getGenreName,
  getGroupCount,
  getBrowsableGenres,
  getCategoryRoute,
} = useBookCategoryBrowse()

const isLibraryTab = computed(() => (getRouteBaseNameString() || '').startsWith('library'))
const group = computed(() => getBookCategoryGroupBySlug(String(route.params.group || '')))
const genre = computed(() => {
  if (!group.value || !route.params.genre) return undefined
  return getGenreBySlug(group.value, String(route.params.genre))
})

// Counts span the whole store, so the library tab leaves them out rather than overstate.
const isCountVisible = computed(() => !isLibraryTab.value)
const { data: counts } = await useBookCategoryCounts()

// A genre sharing its group's slug is the group page itself, so it gets no chip of its own.
function getLinkedGenres(item: BookCategoryGroup) {
  return getBrowsableGenres(item, counts.value).filter(itemGenre => getGenreSlug(itemGenre) !== item.slug)
}
const linkedGenres = computed(() => (group.value ? getLinkedGenres(group.value) : []))

const groupName = computed(() => (group.value ? getGroupName(group.value) : ''))
const genreName = computed(() => (genre.value ? getGenreName(genre.value) : ''))
const categoryName = computed(() => genreName.value || groupName.value)
const pageHeading = computed(() => categoryName.value || $t('store_category_directory_title'))
const pageDescription = computed(() => (categoryName.value
  ? $t('store_category_page_description', { category: categoryName.value })
  : $t('store_category_directory_description')))

const breadcrumbItems = computed(() => {
  const items: Array<{ label: string, to?: ReturnType<typeof getCategoryRoute> }> = [
    { label: $t('store_category_directory_title'), to: getCategoryRoute({ isLibrary: isLibraryTab.value }) },
  ]
  if (group.value) {
    items.push({
      label: groupName.value,
      to: genre.value ? getCategoryRoute({ group: group.value, isLibrary: isLibraryTab.value }) : undefined,
    })
  }
  if (genre.value) items.push({ label: genreName.value })
  return items
})

// Listing

type CategoryItem = BookstoreCMSProduct & { classId: string, title: string, imageUrl: string }

const listingKey = computed(() => [
  'store-category',
  isLibraryTab.value ? 'library' : 'store',
  group.value?.slug || '',
  genre.value || '',
].join(':'))

const { data: firstPage, status: firstPageStatus } = await useAsyncData(
  listingKey,
  () => (group.value
    ? fetchBookstoreCategoryProducts({
        group: group.value.slug,
        genre: genre.value ? getGenreSlug(genre.value) : undefined,
        isLibrary: isLibraryTab.value,
      })
    : Promise.resolve(null)),
)
const isFirstPageLoading = computed(() => firstPageStatus.value === 'pending' && !firstPage.value)

const morePages = ref<BookstoreCMSProduct[]>([])
const nextOffset = ref<string | undefined>()
const hasMoreItems = ref(false)
const isLoadingMore = ref(false)
const loadedPageCount = ref(1)

watch(firstPage, (page) => {
  morePages.value = []
  nextOffset.value = page?.offset
  hasMoreItems.value = !!(page?.hasMore ?? page?.offset)
  loadedPageCount.value = 1
}, { immediate: true })

const visibleItems = computed(() => [...(firstPage.value?.records || []), ...morePages.value]
  .filter((item): item is CategoryItem => !!(item.classId && item.title && item.imageUrl))
  .filter((item) => {
    const bookstoreInfo = getBookstoreInfoByNFTClassIdFromCache(queryCache, item.classId)
    return (isAdultContentEnabled.value || !item.isAdultOnly)
      && !getIsBookDelistedFromCache(queryCache, item.classId)
      && !getIsRegionRestricted(item.restrictedTerritories ?? bookstoreInfo?.restrictedTerritories)
  }))

async function loadMoreItems() {
  if (!group.value || isLoadingMore.value) return
  isLoadingMore.value = true
  const key = listingKey.value
  try {
    const page = await fetchBookstoreCategoryProducts({
      group: group.value.slug,
      genre: genre.value ? getGenreSlug(genre.value) : undefined,
      isLibrary: isLibraryTab.value,
      offset: nextOffset.value,
      // Page 1 came from a cache whose cursor has expired.
      isAfterFirstPage: !nextOffset.value && !morePages.value.length,
    })
    if (key !== listingKey.value) return
    morePages.value = [...morePages.value, ...page.records]
    nextOffset.value = page.offset
    hasMoreItems.value = !!page.offset
    loadedPageCount.value += 1
    useLogEvent('category_load_more', {
      group: group.value.slug,
      genre: genre.value,
      page: loadedPageCount.value,
      is_library: isLibraryTab.value,
    })
  }
  catch (error) {
    hasMoreItems.value = false
    await handleError(error)
  }
  finally {
    isLoadingMore.value = false
  }
}

const { gridClasses, columnMax } = usePaginatedGrid({
  itemsCount: computed(() => visibleItems.value.length),
})

// Analytics

const itemLLMedium = computed(() => {
  if (!group.value) return undefined
  return genre.value ? `category-${group.value.slug}-${getGenreSlug(genre.value)}` : `category-${group.value.slug}`
})

const categoryTag = computed(() => {
  if (!group.value) return ''
  return genre.value ? `category:${group.value.slug}:${getGenreSlug(genre.value)}` : `category:${group.value.slug}`
})

function logCategoryView() {
  // Counts category pages per tab session, so "opened a second category" is one filter.
  let sessionCategoryViewCount: number | undefined
  if (group.value) {
    sessionCategoryViewCount = Number(sessionStorage.getItem(CATEGORY_VIEW_COUNT_KEY) || 0) + 1
    sessionStorage.setItem(CATEGORY_VIEW_COUNT_KEY, String(sessionCategoryViewCount))
  }
  useLogEvent('category_view', {
    group: group.value?.slug,
    genre: genre.value,
    is_library: isLibraryTab.value,
    session_category_view_count: sessionCategoryViewCount,
  })
}

onMounted(logCategoryView)
watch(listingKey, () => {
  if (import.meta.client) logCategoryView()
})

function handleCategoryClick(groupSlug: string, genreValue?: string) {
  useLogEvent('category_click', {
    group: groupSlug,
    genre: genreValue,
    from: group.value ? 'category-page' : 'category-directory',
    is_library: isLibraryTab.value,
  })
}

function handleBookOpen(classId: string, index: number) {
  useLogBrowseBookClick({
    isLibrary: isLibraryTab.value,
    nftClassId: classId,
    rank: index,
    tag: categoryTag.value,
    llSource: CATEGORY_LL_SOURCE,
  })
}

// Head

// The library twin lists a subset of the same category, so it points search engines at the store page.
const canonicalURL = computed(() => {
  const path = localeRoute({
    name: getStoreCategoryRouteName('store'),
    params: {
      group: group.value?.slug || '',
      genre: genre.value ? getGenreSlug(genre.value) : '',
    },
  })?.path || route.path
  return `${runtimeConfig.public.baseURL}${path}`
})

const pageTitle = computed(() => `${pageHeading.value} | ${$t('store_page_title')}`)

useHead(() => ({
  title: pageTitle.value,
  meta: [
    { name: 'description', content: pageDescription.value },
    { property: 'og:title', content: pageTitle.value },
    { property: 'og:description', content: pageDescription.value },
    { property: 'og:url', content: canonicalURL.value },
    { property: 'og:type', content: 'website' },
    ...(group.value && firstPage.value && !visibleItems.value.length
      ? [{ name: 'robots', content: 'noindex, nofollow' }]
      : []),
  ],
  link: [{ rel: 'canonical', href: canonicalURL.value }],
}))
</script>
