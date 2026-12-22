import { getBookCategoryPickTagIdsForTag, type BookCategoryTag } from '~~/shared/constants/book-categories'

// Every genre page checks for its own pick tag, so they share one tag list.
const fetchCachedCMSTagIds = defineCachedFunction(
  async () => (await fetchBookstoreCMSTagsForAll()).records.map(tag => tag.id),
  {
    name: 'store-cms-tag-ids',
    group: 'store',
    swr: true,
    maxAge: 300, // seconds
    getKey: () => 'all',
  },
)

async function fetchBookCategoryFirstPagePickTagIds(tag: BookCategoryTag): Promise<string[]> {
  if (tag.kind !== 'genre') return getBookCategoryPickTagIdsForTag(tag)
  try {
    return getBookCategoryPickTagIdsForTag(tag, new Set(await fetchCachedCMSTagIds()))
  }
  catch (error) {
    // The category's picks still order the page well enough.
    console.error(error)
    return getBookCategoryPickTagIdsForTag(tag)
  }
}

// Page 1 is the same for every visitor and costs a query per pick tag, so share it briefly.
const fetchCachedBookCategoryFirstPage = defineCachedFunction(
  async (tag: BookCategoryTag, pageSize: number, isLibrary: boolean) => fetchBookCategoryPage(tag, {
    pageSize,
    isLibrary,
    pickTagIds: await fetchBookCategoryFirstPagePickTagIds(tag),
  }),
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
  // Picks only lead page 1, so later pages skip them.
  if (nextKey) return fetchBookCategoryPage(tag, { pageSize, nextKey, isLibrary })
  return fetchCachedBookCategoryFirstPage(tag, pageSize, isLibrary)
}
