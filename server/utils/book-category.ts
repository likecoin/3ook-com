import { FetchError } from 'ofetch'

import {
  getBookCategoryPickTagIdsForTag,
  type BookCategoryTag,
} from '~~/shared/constants/book-categories'
import { getBookstoreScopedKey } from '~~/shared/utils/bookstore'

// Airtable cursors are `itr…/rec…`; anything else never came from us.
export function checkIsAirtableOffset(cursor: string) {
  return /^[\w/]+$/.test(cursor)
}

async function fetchPickTagClassIds(tagId: string, isLibrary: boolean): Promise<string[]> {
  try {
    const result = await fetchBookstoreCMSProductsByTagId(tagId, { isLibrary })
    return result.records.flatMap(record => (record.classId ? [record.classId.toLowerCase()] : []))
  }
  catch (error) {
    // A category without its own pick tag yet is the normal case.
    if (error instanceof FetchError && error.statusCode === 404) return []
    throw error
  }
}

// Pick lists change only when an editor reorders a tag, so share them for a few minutes.
const fetchCachedPickClassIds = defineCachedFunction(
  async (tagIds: string[], isLibrary: boolean) => {
    const lists = await Promise.all(tagIds.map(tagId => fetchPickTagClassIds(tagId, isLibrary)))
    return [...new Set(lists.flat())]
  },
  {
    name: 'store-category-picks',
    group: 'store',
    swr: true,
    maxAge: 300, // seconds
    getKey: (tagIds, isLibrary) => `${tagIds.join(',')}:${isLibrary ? 'library' : 'store'}`,
  },
)

// Editor's picks that belong to this category, in pick order.
async function fetchCategoryPicks(tag: BookCategoryTag, { pageSize, isLibrary }: { pageSize: number, isLibrary: boolean }) {
  const pickTagIds = getBookCategoryPickTagIdsForTag(tag)
  if (!pickTagIds.length) return []
  const pickClassIds = (await fetchCachedPickClassIds(pickTagIds, isLibrary)).slice(0, pageSize)
  if (!pickClassIds.length) return []
  const { records } = await fetchAirtableCMSPublicationsByGenres(tag.genres, {
    pageSize,
    isLibrary,
    classIds: pickClassIds,
  })
  const rank = new Map(pickClassIds.map((classId, index) => [classId, index]))
  return records
    .filter(record => record.classId && rank.has(record.classId.toLowerCase()))
    .sort((a, b) => rank.get(a.classId!.toLowerCase())! - rank.get(b.classId!.toLowerCase())!)
}

// A category lists every book of its genres. Page 1 leads with the editor's picks;
// later pages may repeat them, which the client's per-tag dedupe already drops.
export async function fetchBookCategoryListing(
  tag: BookCategoryTag,
  { pageSize = MAX_BOOKSTORE_PAGE_SIZE, nextKey, isLibrary = false }: BookstoreListingFetchOptions = {},
): Promise<FetchBookstoreCMSProductsResponseData> {
  if (nextKey) {
    const page = await fetchAirtableCMSPublicationsByGenres(tag.genres, { pageSize, offset: nextKey, isLibrary })
    return { ...page, hasMore: !!page.offset }
  }

  const [picks, page] = await Promise.all([
    fetchCategoryPicks(tag, { pageSize, isLibrary }),
    fetchWithAirtableCache(
      getBookstoreScopedKey(`category:${tag.slug}:${pageSize}`, isLibrary),
      () => fetchAirtableCMSPublicationsByGenres(tag.genres, { pageSize, isLibrary }),
    ),
  ])
  const pickedClassIds = new Set(picks.map(record => record.classId!.toLowerCase()))
  return {
    records: [
      ...picks,
      ...page.records.filter(record => !record.classId || !pickedClassIds.has(record.classId.toLowerCase())),
    ],
    offset: page.offset,
    hasMore: page.hasMore,
  }
}
