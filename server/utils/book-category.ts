import type { BookCategoryTag } from '~~/shared/constants/book-categories'

// Page 1 is the same for every visitor and costs a query per pick tag, so share it briefly.
const fetchCachedBookCategoryFirstPage = defineCachedFunction(
  (tag: BookCategoryTag, pageSize: number, isLibrary: boolean) => fetchBookCategoryPage(tag, { pageSize, isLibrary }),
  {
    name: 'store-category-first-page',
    group: 'store',
    swr: true,
    maxAge: 300, // seconds
    getKey: (tag, pageSize, isLibrary) => `${tag.slug}:${pageSize}:${isLibrary ? 'library' : 'store'}`,
  },
)

export function fetchBookstoreCategoryListing(
  tag: BookCategoryTag,
  { pageSize = MAX_BOOKSTORE_PAGE_SIZE, nextKey, isLibrary = false }: BookstoreListingFetchOptions = {},
): Promise<FetchBookstoreCMSProductsResponseData> {
  if (nextKey) return fetchBookCategoryPage(tag, { pageSize, nextKey, isLibrary })
  return fetchCachedBookCategoryFirstPage(tag, pageSize, isLibrary)
}
