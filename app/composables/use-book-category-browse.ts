import {
  BOOK_CATEGORY_GROUPS,
  getBookCategoryGroupI18nKey,
  getGenreI18nKey,
  getGenreSlug,
  type BookCategoryGroup,
  type BookCategoryGroupSlug,
} from '~~/shared/constants/book-categories'
import { getStoreCategoryRouteName } from '~~/shared/constants/store-routes'

const BOOK_CATEGORY_COUNTS_KEY = 'store-category-counts'

// Genres below this many books are folded into their group rather than linked on their own.
export const BROWSE_GENRE_MIN_BOOK_COUNT = 10

// Item links and their clicks share this source, so category purchases can be attributed.
export const CATEGORY_LL_SOURCE = 'category'

export const BOOK_CATEGORY_GROUP_ICONS: Record<BookCategoryGroupSlug, string> = {
  'fiction': 'i-material-symbols-auto-stories-rounded',
  'society-politics': 'i-material-symbols-groups-rounded',
  'history-biography': 'i-material-symbols-history-edu-rounded',
  'mind-growth': 'i-material-symbols-psychology-rounded',
  'religion-philosophy': 'i-material-symbols-self-improvement-rounded',
  'literature': 'i-material-symbols-ink-pen-rounded',
  'business': 'i-material-symbols-business-center-rounded',
  'lifestyle-travel': 'i-material-symbols-travel-explore-rounded',
  'children-teens': 'i-material-symbols-child-friendly-rounded',
  'language-education': 'i-material-symbols-translate-rounded',
  'science-technology': 'i-material-symbols-biotech-rounded',
  'arts-design': 'i-material-symbols-stylus-brush-rounded',
}

export function useBookCategoryCounts() {
  return useAsyncData(
    BOOK_CATEGORY_COUNTS_KEY,
    () => fetchBookstoreCategoryCounts().then(result => result.counts),
    { default: () => ({} as Record<string, number>) },
  )
}

export function useBookCategoryBrowse() {
  const { t: $t } = useI18n()
  const localeRoute = useLocaleRoute()

  function getGroupName(group: BookCategoryGroup) {
    return $t(getBookCategoryGroupI18nKey(group.slug))
  }

  function getGenreName(genre: string) {
    const i18nKey = getGenreI18nKey(genre)
    return i18nKey ? $t(i18nKey) : genre
  }

  function getGroupCount(group: BookCategoryGroup, counts: Record<string, number>) {
    return group.genres.reduce((sum, genre) => sum + (counts[genre] || 0), 0)
  }

  // Genres worth their own link, largest first.
  function getBrowsableGenres(group: BookCategoryGroup, counts: Record<string, number>) {
    return group.genres
      .filter(genre => (counts[genre] || 0) >= BROWSE_GENRE_MIN_BOOK_COUNT)
      .sort((a, b) => (counts[b] || 0) - (counts[a] || 0))
  }

  function getCategoryRoute({
    group,
    genre,
    isLibrary = false,
    query,
  }: {
    group?: BookCategoryGroup
    genre?: string
    isLibrary?: boolean
    query?: Record<string, string | undefined>
  } = {}) {
    return localeRoute({
      name: getStoreCategoryRouteName(isLibrary ? 'library' : 'store'),
      params: {
        group: group?.slug || '',
        genre: group && genre ? getGenreSlug(genre) : '',
      },
      query,
    })
  }

  return {
    groups: BOOK_CATEGORY_GROUPS,
    getGroupName,
    getGenreName,
    getGroupCount,
    getBrowsableGenres,
    getCategoryRoute,
  }
}
