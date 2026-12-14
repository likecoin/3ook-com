import * as v from 'valibot'

import { getBookCategoryGroupBySlug, getGenreBySlug } from '~~/shared/constants/book-categories'
import { checkIsEVMAddress } from '~~/shared/utils'
import { normalizeBookKeyword, normalizePublishedYear } from '~~/shared/utils/bookstore'

const PaginationFields = {
  limit: v.optional(v.union([v.string(), v.array(v.string())])),
  offset: v.optional(v.union([v.string(), v.array(v.string())])),
}

// Library tab passes `library=1` to restrict listings/genre to Plus-reading titles;
// search lists them first instead.
const LibraryFilterField = {
  library: v.optional(v.union([v.string(), v.array(v.string())])),
}

export const StoreStakingBooksQuerySchema = v.object({
  sort_by: v.optional(v.union([v.string(), v.array(v.string())])),
  sort_order: v.optional(v.union([v.string(), v.array(v.string())])),
  // Collective indexer pagination cursor (`pagination.key`); request-specific.
  key: v.optional(v.union([v.string(), v.array(v.string())])),
  // Cursor-based pagination — `limit` only, no offset.
  limit: PaginationFields.limit,
})

export const StoreProductsQuerySchema = v.object({
  tag: v.pipe(
    v.optional(v.union([v.string(), v.array(v.string())])),
    v.transform(val => (Array.isArray(val) ? val[0] : val)),
  ),
  ...PaginationFields,
  ...LibraryFilterField,
})

export const StoreSearchQuerySchema = v.object({
  q: v.pipe(
    v.union([v.string(), v.array(v.string())]),
    v.transform(val => ((Array.isArray(val) ? val[0] : val) || '').trim()),
    v.minLength(1, 'SEARCH_TERM_REQUIRED'),
  ),
  ...PaginationFields,
  ...LibraryFilterField,
})

export const StoreKeywordQuerySchema = v.object({
  keyword: v.pipe(
    v.union([v.string(), v.array(v.string())]),
    v.transform(val => normalizeBookKeyword((Array.isArray(val) ? val[0] : val) || '')),
    v.minLength(1, 'KEYWORD_REQUIRED'),
  ),
  ...PaginationFields,
  ...LibraryFilterField,
})

export const StoreYearQuerySchema = v.object({
  year: v.pipe(
    v.union([v.string(), v.array(v.string())]),
    v.transform(val => normalizePublishedYear((Array.isArray(val) ? val[0] : val) || '')),
    v.minLength(1, 'INVALID_YEAR'),
  ),
  ...PaginationFields,
  ...LibraryFilterField,
})

export const StoreForYouQuerySchema = v.object({
  // Product-page seed: biases scoring toward this book's genre/author pools.
  seed: v.pipe(
    v.optional(v.union([v.string(), v.array(v.string())])),
    v.transform(val => (Array.isArray(val) ? val[0] : val)),
    v.check(val => !val || checkIsEVMAddress(val), 'INVALID_SEED'),
  ),
  // Fixed single page — personalized rankings don't paginate stably.
  limit: PaginationFields.limit,
  ...LibraryFilterField,
})

export const StoreGenreQuerySchema = v.object({
  q: v.pipe(
    v.union([v.string(), v.array(v.string())]),
    v.check(
      val => !!(Array.isArray(val) ? val[0] : val),
      'GENRE_REQUIRED',
    ),
  ),
  ...PaginationFields,
  ...LibraryFilterField,
})

const optionalQueryValueField = v.pipe(
  v.optional(v.union([v.string(), v.array(v.string())])),
  v.transform(val => (Array.isArray(val) ? val[0] : val) || ''),
)

export const StoreCategoryQuerySchema = v.pipe(
  v.object({
    group: v.pipe(
      v.union([v.string(), v.array(v.string())]),
      v.transform(val => (Array.isArray(val) ? val[0] : val) || ''),
      v.check(val => !!getBookCategoryGroupBySlug(val), 'INVALID_CATEGORY_GROUP'),
    ),
    genre: optionalQueryValueField,
    // Set when the caller has no cursor for page 2, e.g. page 1 came from a cache
    // whose cursor already expired.
    after_first: optionalQueryValueField,
    ...PaginationFields,
    ...LibraryFilterField,
  }),
  v.check(
    ({ group, genre }) => !genre || !!getGenreBySlug(getBookCategoryGroupBySlug(group)!, genre),
    'INVALID_CATEGORY_GENRE',
  ),
)
