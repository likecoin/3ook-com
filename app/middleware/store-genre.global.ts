import { getBookCategoryGroupByGenre, getGenreSlug } from '~~/shared/constants/book-categories'
import { getStoreCategoryRouteName } from '~~/shared/constants/store-routes'

// Search params that narrow a ?genre= listing further, which a category page can't express.
const NARROWING_QUERY_KEYS = ['q', 'author', 'publisher', 'owner_wallet', 'keyword', 'year', 'affiliate']

// A plain ?genre= listing is the same list as its category page,
// so send it there and keep one indexed URL. Link tags ride along.
export default defineNuxtRouteMiddleware((to) => {
  const genre = Array.isArray(to.query.genre) ? to.query.genre[0] : to.query.genre
  if (!genre) return

  const getRouteBaseNameString = useRouteBaseNameString()
  const routeName = getRouteBaseNameString(to)
  if (!getIsStoreListingTabRouteName(routeName)) return
  if (getStoreTagIdFromRoute(to)) return
  if (NARROWING_QUERY_KEYS.some(key => to.query[key] !== undefined)) return

  const group = getBookCategoryGroupByGenre(genre)
  if (!group) return

  const genreSlug = getGenreSlug(genre)
  const { genre: _genre, ...query } = to.query
  const localeRoute = useLocaleRoute()
  return navigateTo(localeRoute({
    name: getStoreCategoryRouteName(routeName),
    params: { group: group.slug, genre: genreSlug === group.slug ? '' : genreSlug },
    query,
  }), { redirectCode: 301 })
})
