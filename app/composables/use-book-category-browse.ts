import type { BookCategoryGroup } from '~~/shared/constants/book-categories'
import { getGenreI18nKey, getGenreSlug } from '~~/shared/utils/book-category'

const BOOK_CATEGORY_COUNTS_KEY = 'store-category-counts'

// Genres below this many books are left inside their group rather than linked on their own.
export const BROWSE_GENRE_MIN_BOOK_COUNT = 10

// Counts only decide which genre chips show, so they load on the client and never block a page.
// The library counts only its own books, so a chip never leads to an empty page.
export function useBookCategoryCounts(isLibrary: boolean) {
  return useAsyncData(
    `${BOOK_CATEGORY_COUNTS_KEY}:${isLibrary ? 'library' : 'store'}`,
    () => fetchBookstoreCategoryCounts({ isLibrary }).then(result => result.counts),
    { default: () => ({} as Record<string, number>), server: false, lazy: true },
  )
}

export function useBookCategoryBrowse() {
  const { t: $t } = useI18n()

  function getGenreName(genre: string) {
    const i18nKey = getGenreI18nKey(genre)
    return i18nKey ? $t(i18nKey) : genre
  }

  // Genres worth their own chip, largest first. A genre named like its group is the group page itself.
  function getBrowsableGenres(group: BookCategoryGroup, counts: Record<string, number>) {
    return group.genres
      .filter(genre => getGenreSlug(genre) !== group.slug)
      .filter(genre => (counts[genre] || 0) >= BROWSE_GENRE_MIN_BOOK_COUNT)
      .sort((a, b) => (counts[b] || 0) - (counts[a] || 0))
  }

  return {
    getGenreName,
    getBrowsableGenres,
  }
}
