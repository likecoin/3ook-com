import {
  checkIsYearListingCursor,
  fetchBookstoreYearListing,
  respondWithBookstoreAPI,
} from '~~/server/utils/bookstore'
import { StoreYearQuerySchema } from '~~/server/schemas/store'

export default defineEventHandler(async (event) => {
  const { year } = await getValidatedQuery(event, createValidator(StoreYearQuerySchema))
  return respondWithBookstoreAPI(
    event,
    opts => fetchBookstoreYearListing(year, opts),
    {
      validateCursor: cursor => checkIsYearListingCursor(cursor, year),
      notFoundStatusCode: 501,
      notFoundStatusMessage: 'LIST_NOT_IMPLEMENTED',
    },
  )
})
