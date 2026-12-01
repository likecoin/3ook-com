import { StoreYearQuerySchema } from '~~/server/schemas/store'

export default defineEventHandler(async (event) => {
  const query = await getValidatedQuery(event, createValidator(StoreYearQuerySchema))
  const pageSize = parseBookstorePageSize(query.limit)
  const offset = (Array.isArray(query.offset) ? query.offset[0] : query.offset) || undefined
  const isLibrary = parseIsLibraryQuery(query.library)

  try {
    const result = await fetchAirtableCMSPublicationsByYear(query.year, { pageSize, offset, isLibrary })
    // Not kept in the Airtable cache: its records outlive the offset cursor,
    // which would strand the reader on page 1 of a year that spans several.
    setHeader(event, 'cache-control', offset ? 'no-store' : 'public, max-age=60')
    return stripRecommendationMetadata(result)
  }
  catch (error) {
    throw createAirtableListingError(error)
  }
})
