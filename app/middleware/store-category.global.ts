import { BOOK_CATEGORY_OTHER_GENRE, BOOK_CATEGORY_OTHER_SLUG } from '~~/shared/constants/book-categories'
import {
  getBookCategoryGroupByGenre,
  getBookCategoryTag,
  getRetiredShelfRedirect,
  getGenreSlug,
} from '~~/shared/utils/book-category'

// Search params that narrow a ?genre= listing further, which a category page can't express.
const NARROWING_QUERY_KEYS = ['q', 'author', 'publisher', 'owner_wallet', 'keyword', 'year', 'affiliate']

// Browsers cache a 301, which would outlive the preview flag being turned off.
// Make it permanent once categories are on for everyone.
const REDIRECT_CODE = 302

function getGenreTagId(genre: string): string | undefined {
  if (genre === BOOK_CATEGORY_OTHER_GENRE) return BOOK_CATEGORY_OTHER_SLUG
  const group = getBookCategoryGroupByGenre(genre)
  if (!group) return undefined
  // Resolves fiction's genre to its group, like the listing does.
  const tagId = getGenreSlug(genre)
  return getBookCategoryTag(tagId)?.slug
}

// Retired shelves and plain ?genre= listings both have a category page now,
// so send them there and keep one indexed URL. Link tags ride along.
export default defineNuxtRouteMiddleware((to) => {
  if (!useIsStoreCategoryEnabled().value) return
  const getRouteBaseNameString = useRouteBaseNameString()
  const routeName = getRouteBaseNameString(to)
  if (!getIsStoreListingTabRouteName(routeName)) return

  const tagId = getStoreTagIdFromRoute(to)
  const localeRoute = useLocaleRoute()
  const redirectTagId = getRetiredShelfRedirect(tagId)
  if (redirectTagId) {
    const { tag: _tag, ...query } = to.query
    return navigateTo(localeRoute({ name: routeName, params: { tagId: redirectTagId }, query }), { redirectCode: REDIRECT_CODE })
  }

  const genre = Array.isArray(to.query.genre) ? to.query.genre[0] : to.query.genre
  if (!genre || tagId) return
  if (NARROWING_QUERY_KEYS.some(key => to.query[key] !== undefined)) return
  const genreTagId = getGenreTagId(genre)
  if (!genreTagId) return
  const { genre: _genre, ...query } = to.query
  return navigateTo(localeRoute({ name: routeName, params: { tagId: genreTagId }, query }), { redirectCode: REDIRECT_CODE })
})
