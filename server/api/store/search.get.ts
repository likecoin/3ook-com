import { FetchError } from 'ofetch'

import { StoreSearchQuerySchema } from '~~/server/schemas/store'

export default defineEventHandler(async (event) => {
  // Validate outside the try so a 400 is not rethrown as UNEXPECTED_ERROR.
  const query = await getValidatedQuery(event, createValidator(StoreSearchQuerySchema))
  const searchTerm = query.q
  try {
    const pageSize = parseBookstorePageSize(query.limit)
    const offset = (Array.isArray(query.offset) ? query.offset[0] : query.offset) || undefined
    const isLibrary = (Array.isArray(query.library) ? query.library[0] : query.library) === '1'

    const result = isLibrary
      ? await fetchAirtableCMSPublicationsBySearchTermLibraryFirst(searchTerm, { pageSize, offset })
      : await fetchAirtableCMSPublicationsBySearchTerm(searchTerm, { pageSize, offset })
    setHeader(event, 'cache-control', 'public, max-age=60, stale-while-revalidate=600')
    return stripRecommendationMetadata(result)
  }
  catch (error) {
    if (error instanceof FetchError) {
      const { statusCode: code, data } = error
      const type = data?.error?.type
      if (code === 401 && type === 'AUTHENTICATION_REQUIRED') {
        throw createError({
          status: 401,
          message: 'INVALID_API_SECRET',
        })
      }
      if (code === 422) {
        throw createError({
          status: 422,
          message: 'OFFSET_EXPIRED',
        })
      }
    }
    console.error(error)
    throw createError({
      statusCode: 500,
      statusMessage: 'UNEXPECTED_ERROR',
    })
  }
})
