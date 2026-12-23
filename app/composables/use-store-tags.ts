import { useMediaQuery } from '@vueuse/core'
import type { RouteLocationNormalizedLoaded } from 'vue-router'

import {
  BOOK_CATEGORY_GROUPS,
  BOOK_CATEGORY_OTHER_SLUG,
  BOOK_CATEGORY_PILLS_PLACEHOLDER_TAG_ID,
  PILL_BAR_HIDDEN_TAG_IDS,
} from '~~/shared/constants/book-categories'
import {
  getBookCategoryGroupByShelfTagId,
  getBookCategoryShelfTagIds,
  getBookCategoryGroupI18nKey,
  getBookCategoryTag,
  getGenreI18nKey,
} from '~~/shared/utils/book-category'

export const STAKING_SORT_TAG_PREFIX = 'staking-'
// New-book tags keep their Airtable order instead of being ranked by staking.
export const NEW_BOOKS_TAG_PREFIX = 'new-books-'

type StoreTagRoute = Pick<RouteLocationNormalizedLoaded, 'params' | 'query'>

// The listing tag lives in the URL path (/store/<tagId>); ?tag= is a legacy
// alias the store-tag middleware redirects into the path.
export function getStoreTagIdFromRoute(route: StoreTagRoute): string {
  return getRouteParamString(route, 'tagId') || getRouteQueryString(route, 'tag')
}

interface StoreTagsOptions {
  routeName: Ref<string>
  isLibraryTab: Ref<boolean>
  // Default true. Product routes pass false: they read the tag from ?tag= only
  // (their hash drives the info tabs) and keep their query out of tag links.
  isListingPage?: MaybeRefOrGetter<boolean>
}

// Tag selector state for the store/library listing page: staking sort tabs,
// CMS tags, the tag route query, and tag-derived labels.
export function useStoreTags({
  routeName,
  isLibraryTab,
  isListingPage = true,
}: StoreTagsOptions) {
  const { t: $t, locale } = useI18n()
  const localeRoute = useLocaleRoute()
  const route = useRoute()
  const getRouteQuery = useRouteQuery()
  const queryCache = useQueryCache()
  const { loggedIn: hasLoggedIn } = useUserSession()
  const isMobile = useMediaQuery('(max-width: 425px)')
  const isStoreCategoryEnabled = useIsStoreCategoryEnabled()

  // Behind the flag, category slugs fall through to CMS tags as before.
  function getCategoryTag(id: string) {
    return isStoreCategoryEnabled.value ? getBookCategoryTag(id) : undefined
  }

  const STAKING_SORT_OPTIONS = [
    { value: 'total-staked', isPublic: true },
    { value: 'staker-count' },
    { value: 'recent' },
  ].map(option => ({
    ...option,
    isPublic: !!option.isPublic,
    value: `${STAKING_SORT_TAG_PREFIX}${option.value}`,
  }))
  const STAKING_TAG_DEFAULT = STAKING_SORT_OPTIONS[0]!.value
  // The library always lands on the usage-ranked (熱門) tab regardless of login status.
  // On the store, signed-in readers land on their personalized feed while signed-out
  // visitors get the staking-ranked landing as the default tab.
  const defaultTagId = computed(() => {
    if (isLibraryTab.value) return BOOKSTORE_POPULAR_LIST_TYPE
    return hasLoggedIn.value ? BOOKSTORE_FOR_YOU_LIST_TYPE : STAKING_TAG_DEFAULT
  })

  function getIsDefaultTagId(id: string) {
    return id === defaultTagId.value
  }

  function getIsLocalHistoriesTagId(id: string) {
    return id === 'local-histories'
  }

  function getIsStakingTagId(id: string) {
    return id.startsWith(STAKING_SORT_TAG_PREFIX)
  }

  function getIsForYouTagId(id: string) {
    return id === BOOKSTORE_FOR_YOU_LIST_TYPE
  }

  // Strict tab separation: a tag only belongs to the tab it's flagged for,
  // so a cross-tab deep link (e.g. /library?tag=<store-only tag>) resolves to the default.
  function getIsTagIdValidForTab(id: string) {
    // The tab's default tag is always valid.
    if (getIsDefaultTagId(id)) return true
    // Only marks where the category pills go, so its URL falls back to the default listing.
    if (id === BOOK_CATEGORY_PILLS_PLACEHOLDER_TAG_ID) return false
    // The personalized feed is logged-in only; guest deep links resolve to the default.
    if (getIsForYouTagId(id)) return hasLoggedIn.value
    // Categories list both tabs' books, so they belong to both.
    if (getCategoryTag(id)) return true
    // Staking sort and local histories are store-only entries.
    if (getIsStakingTagId(id) || getIsLocalHistoriesTagId(id)) return !isLibraryTab.value
    // CMS tags must carry the flag matching the current tab.
    // Unknown tags (not yet loaded) are treated as valid until their data arrives to avoid a false redirect.
    const tag = getBookstoreCMSTagByIdFromCache(queryCache, id)
    if (!tag) return true
    return isLibraryTab.value ? tag.isForLibrary : tag.isForStore
  }

  const fallbackTagId = computed(() =>
    toValue(isListingPage) ? defaultTagId.value : '')

  const tagId = computed({
    get: () => {
      const id = toValue(isListingPage)
        ? getStoreTagIdFromRoute(route)
        : getRouteQuery('tag', '')
      if (!id) return fallbackTagId.value
      return getIsTagIdValidForTab(id) ? id : fallbackTagId.value
    },
    set: async (id) => {
      await navigateTo(getTagTo(id))
    },
  })
  const isDefaultTagId = computed(() => getIsDefaultTagId(tagId.value))
  const isStakingTagId = computed(() => getIsStakingTagId(tagId.value))
  const isPopularTagId = computed(() => tagId.value === BOOKSTORE_POPULAR_LIST_TYPE)
  const isBestsellingTagId = computed(() => tagId.value === BOOKSTORE_BESTSELLING_LIST_TYPE)
  const isForYouTagId = computed(() => getIsForYouTagId(tagId.value))
  const activeCategoryTag = computed(() => getCategoryTag(tagId.value))
  // The category a page sits in: its group, its genres and its own CMS shelves.
  // That group's pill stays lit in the header and its chips show on the page.
  const activeCategoryGroup = computed(() => {
    const categoryTag = activeCategoryTag.value
    if (categoryTag) return categoryTag.kind === 'other' ? undefined : categoryTag.group
    return isStoreCategoryEnabled.value ? getBookCategoryGroupByShelfTagId(tagId.value) : undefined
  })
  const headerTagId = computed(() => activeCategoryGroup.value?.slug ?? tagId.value)
  const normalizedLocale = computed(() => locale.value === 'zh-Hant' ? 'zh' : 'en')

  // The active category's own CMS shelves that this tab lists, for its chips.
  const activeCategoryShelves = computed(() => {
    const group = activeCategoryGroup.value
    if (!group) return []
    return getBookCategoryShelfTagIds(group.slug).flatMap((id) => {
      const tag = getBookstoreCMSTagByIdFromCache(queryCache, id)
      if (!tag || !getIsCMSTagListedForTab(tag, isLibraryTab.value)) return []
      return [{ id, label: tag.name[normalizedLocale.value] }]
    })
  })
  // Lists the API hands back already ranked, so the page must not re-sort them by staking.
  const isPreRankedTagId = computed(() => isPopularTagId.value
    || isBestsellingTagId.value
    // The editor's Airtable order is the chart's whole point,
    // so it holds wherever the tag renders — not gated on the tab.
    || getIsLibraryChartTagId(tagId.value)
    // The library's free tab is that reading ranking narrowed to free books;
    // the store's free tab is still upstream timestamp order,
    // and sorts like any other tag.
    || (isLibraryTab.value && tagId.value === BOOKSTORE_FREE_LIST_TYPE)
    // Categories arrive with the editor's picks first, which a staking sort would undo.
    || !!activeCategoryTag.value)
  // Stake ranking is a storefront signal, mirroring the staking tabs the library
  // drops, so only the store's feed lifts staked books to the front.
  const isForYouStakingLifted = computed(() => isForYouTagId.value && !isLibraryTab.value)

  function getStakingTagLabel(tagId: string) {
    const suffix = tagId.slice(STAKING_SORT_TAG_PREFIX.length) || 'total-staked'
    switch (suffix) {
      case 'staker-count':
        return $t('staking_explore_sort_staker_count')
      case 'recent':
        return $t('staking_explore_sort_recent')
      case 'total-staked':
      default:
        return $t('staking_explore_sort_total_staked')
    }
  }

  const activeCMSTag = computed(() => {
    // A category may share its slug with a retired shelf; the category wins.
    if (activeCategoryTag.value) return undefined
    return getBookstoreCMSTagByIdFromCache(queryCache, tagId.value)
  })

  function getCategoryTagLabel(id: string) {
    const categoryTag = getBookCategoryTag(id)
    if (!categoryTag) return ''
    if (categoryTag.kind === 'other') return $t('book_category_group.other')
    if (categoryTag.kind === 'group') return $t(getBookCategoryGroupI18nKey(categoryTag.group.slug))
    const genreI18nKey = getGenreI18nKey(categoryTag.genre)
    return genreI18nKey ? $t(genreI18nKey) : categoryTag.genre
  }

  function getTagTo(value: string) {
    if (getIsLocalHistoriesTagId(value)) {
      return localeRoute({ name: 'local-histories' })
    }
    return localeRoute({
      name: routeName.value,
      // NOTE: The default tag maps to the default listing URL; '' drops the optional param
      params: { tagId: getIsDefaultTagId(value) ? '' : value },
      query: toValue(isListingPage) ? { ...route.query } : {},
    })
  }

  const allTagItems = computed(() => {
    // The personalized feed needs a session; guests never see the pill.
    const forYouTags = hasLoggedIn.value
      ? [{ label: $t('store_tag_for_you'), value: BOOKSTORE_FOR_YOU_LIST_TYPE }]
      : []

    // Stake ranking is a storefront signal; the library ranks by reading instead.
    const stakingTags = isLibraryTab.value
      ? []
      : STAKING_SORT_OPTIONS
          .map(option => ({
            ...option,
            label: getStakingTagLabel(option.value),
          }))
          .filter(option => tagId.value === option.value || option.isPublic)

    // Built-in list types (latest/free/drm-free) are mirrored as CMS tags so editors
    // control their ordering here, hence they surface through cmsTags like any other tag.
    const allCMSTags = getBookstoreCMSTagsFromCache(queryCache)
    // Categories replace the genre shelves; behind the flag, nothing is hidden.
    const retiredShelfTagIds = isStoreCategoryEnabled.value ? PILL_BAR_HIDDEN_TAG_IDS : new Set<string>()
    const cmsTags = allCMSTags
      .filter((tag) => {
        if (tag.id === BOOK_CATEGORY_PILLS_PLACEHOLDER_TAG_ID) return false
        if (retiredShelfTagIds.has(tag.id)) return false
        // A category owns its slug, so a tag sharing it would only open the category page.
        if (getCategoryTag(tag.id)) return false
        // Always surface the active tag, even if it isn't flagged for this tab.
        if (tag.id === tagId.value) return true
        return getIsCMSTagListedForTab(tag, isLibraryTab.value)
      })
      .map(tag => ({
        label: tag.name[normalizedLocale.value],
        value: tag.id,
      }))

    // Category pills sit where editors put the placeholder tag;
    // without one, where they had put the first shelf the categories replace.
    const categoryTags = isStoreCategoryEnabled.value
      ? [...BOOK_CATEGORY_GROUPS.map(group => group.slug), BOOK_CATEGORY_OTHER_SLUG]
          .map(value => ({ label: getCategoryTagLabel(value), value }))
      : []
    const visibleTagIds = new Set(cmsTags.map(tag => tag.value))
    const anchorTag = allCMSTags.find(tag => tag.id === BOOK_CATEGORY_PILLS_PLACEHOLDER_TAG_ID)
      ?? allCMSTags.find(tag => retiredShelfTagIds.has(tag.id))
    const precedingCMSTag = anchorTag
      ? allCMSTags.slice(0, allCMSTags.indexOf(anchorTag)).reverse().find(tag => visibleTagIds.has(tag.id))
      : undefined
    const insertIndex = precedingCMSTag
      ? cmsTags.findIndex(tag => tag.value === precedingCMSTag.id) + 1
      : (anchorTag ? 0 : cmsTags.length)
    cmsTags.splice(insertIndex, 0, ...categoryTags)

    // Always surface the active CMS tag even if it's absent from the cached list
    // (e.g. a newly created tag not yet reflected in the cached tag list).
    if (
      activeCMSTag.value
      && !retiredShelfTagIds.has(activeCMSTag.value.id)
      && !cmsTags.some(t => t.value === activeCMSTag.value!.id)
    ) {
      cmsTags.push({
        label: activeCMSTag.value.name[normalizedLocale.value],
        value: activeCMSTag.value.id,
      })
    }

    // Local histories is a store-only entry; the library tab omits it.
    const visibleCMSTags = isLibraryTab.value
      ? cmsTags.filter(tag => !getIsLocalHistoriesTagId(tag.value))
      : cmsTags

    // On mobile, pin the local-histories CMS tag last.
    const ordered = [...forYouTags, ...stakingTags, ...visibleCMSTags]
    if (isMobile.value) {
      const localHistoriesIndex = ordered.findIndex(tag => getIsLocalHistoriesTagId(tag.value))
      if (localHistoriesIndex !== -1) {
        ordered.push(...ordered.splice(localHistoriesIndex, 1))
      }
    }

    return ordered.map(item => ({
      ...item,
      to: getTagTo(item.value),
    }))
  })

  function mapTagIdToAPIStakingSortValue(tagId: string): 'staked_amount' | 'last_staked_at' | 'number_of_stakers' {
    const suffix = tagId.slice(STAKING_SORT_TAG_PREFIX.length) || 'total-staked'
    switch (suffix) {
      case 'staker-count':
        return 'number_of_stakers'
      case 'recent':
        return 'last_staked_at'
      case 'total-staked':
      default:
        return 'staked_amount'
    }
  }

  const tagName = computed(() => {
    if (isStakingTagId.value) {
      return getStakingTagLabel(tagId.value)
    }
    if (activeCategoryTag.value) return getCategoryTagLabel(tagId.value)
    return activeCMSTag.value?.name[normalizedLocale.value] || ''
  })

  return {
    STAKING_TAG_DEFAULT,
    tagId,
    headerTagId,
    activeCategoryTag,
    activeCategoryGroup,
    activeCategoryShelves,
    isStoreCategoryEnabled,
    isDefaultTagId,
    isStakingTagId,
    isForYouTagId,
    isForYouStakingLifted,
    isPreRankedTagId,
    getIsLocalHistoriesTagId,
    normalizedLocale,
    activeCMSTag,
    allTagItems,
    mapTagIdToAPIStakingSortValue,
    tagName,
  }
}
