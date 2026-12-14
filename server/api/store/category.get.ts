import {
  getBookCategoryGroupBySlug,
  getGenreBySlug,
} from '~~/shared/constants/book-categories'
import { getBookstoreScopedKey } from '~~/shared/utils/bookstore'
import { StoreCategoryQuerySchema } from '~~/server/schemas/store'

export default defineEventHandler(async (event) => {
  const query = await getValidatedQuery(event, createValidator(StoreCategoryQuerySchema))
  const group = getBookCategoryGroupBySlug(query.group)!
  const genre = query.genre ? getGenreBySlug(group, query.genre) : undefined
  const genres = genre ? [genre] : group.genres
  const pageSize = parseBookstorePageSize(query.limit)
  const offset = (Array.isArray(query.offset) ? query.offset[0] : query.offset) || undefined
  const isLibrary = parseIsLibraryQuery(query.library)
  const fetchPage = (pageOffset?: string) =>
    fetchAirtableCMSPublicationsByGenres(genres, { pageSize, offset: pageOffset, isLibrary })

  try {
    if (offset || query.after_first) {
      setHeader(event, 'cache-control', 'no-store')
      // Without a cursor, walk page 1 live just to get one for page 2.
      const pageOffset = offset || (await fetchPage()).offset
      if (!pageOffset) return { records: [], hasMore: false }
      return stripRecommendationMetadata(await fetchPage(pageOffset))
    }

    const cacheKey = getBookstoreScopedKey(`category:${group.slug}:${genre || ''}:${pageSize}`, isLibrary)
    const result = await fetchWithAirtableCache(cacheKey, () => fetchPage())
    setHeader(event, 'cache-control', 'public, max-age=60')
    return stripRecommendationMetadata(result)
  }
  catch (error) {
    throw createAirtableListingError(error)
  }
})
