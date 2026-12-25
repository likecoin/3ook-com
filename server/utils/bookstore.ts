import type { H3Event } from 'h3'
import { FetchError } from 'ofetch'
import { getLikeCoinAPIFetch } from '~~/shared/utils/api'
import type { BookCategoryTag } from '~~/shared/utils/book-category'
import { BOOKSTORE_API_BASE_PATH, MAX_BOOKSTORE_PAGE_SIZE, type BOOKSTORE_FREE_LIST_TYPE, type BookstoreBuiltInListType, getBookEntityName } from '~~/shared/utils/bookstore'
import { filterMeaningfulKeywords } from '~~/shared/utils/recommendation'

export const BUILT_IN_LIST_PATHS: Record<BookstoreBuiltInListType, string> = {
  'latest': `${BOOKSTORE_API_BASE_PATH}/list`,
  'free': `${BOOKSTORE_API_BASE_PATH}/list/free`,
  'drm-free': `${BOOKSTORE_API_BASE_PATH}/list/drm-free`,
  'popular': `${BOOKSTORE_API_BASE_PATH}/list/popular`,
  'bestselling': `${BOOKSTORE_API_BASE_PATH}/list/bestselling`,
}

const YEAR_LIST_PATH = `${BOOKSTORE_API_BASE_PATH}/list/year`
const BOOK_CATEGORY_LIST_PATH = `${BOOKSTORE_API_BASE_PATH}/list/genre`

export async function fetchBookstoreGenreCounts({ isLibrary = false }: { isLibrary?: boolean } = {}): Promise<Record<string, number>> {
  const fetch = getLikeCoinAPIFetch()
  const { counts } = await fetch<{ counts: Record<string, number> }>(`${BOOK_CATEGORY_LIST_PATH}/counts`, {
    query: { library: isLibrary ? '1' : undefined },
  })
  return counts
}

interface NFTBookPrice {
  price?: number
  priceInDecimalByCurrency?: BookPriceInDecimalByCurrency
  isUnlisted?: boolean
}

interface NFTBookListingInfo {
  id?: string
  classId?: string
  name?: string
  productImageUrl?: string
  inLanguage?: string
  isAdultOnly?: boolean
  restrictedTerritories?: string[]
  availableTerritories?: string[]
  productType?: BookProductType
  isPlusReadingEnabled?: boolean
  hideDownload?: boolean
  timestamp?: number
  prices?: NFTBookPrice[]
  // Denormalized cheapest listed price (in major units, i.e. priceInDecimal/100).
  // Falls back to scanning `prices` when absent (e.g. docs predating backfill).
  minPrice?: number
  // Recommendation metadata. `author` is a BookEntity, hence getBookEntityName.
  genre?: string
  author?: BookEntity
  keywords?: string[]
}

interface NFTBookCMSTagsResponse {
  list: Array<Parameters<typeof normalizeCMSTag>[0]>
}

interface NFTBookListResponse {
  list: NFTBookListingInfo[]
  // /cms/list paginates by numeric offset; /list* by timestamp cursor.
  nextOffset?: number | null
  nextKey?: number | null
}

interface NFTBookStringCursorListResponse {
  list: NFTBookListingInfo[]
  // /list/popular resumes from the previous page's last class id: ranking ties
  // (most of the catalogue sits at zero reading time) can't be resumed from a value.
  // /list/year prefixes that id with the publication date.
  nextKey?: string | null
}

export interface BookstoreListingFetchOptions {
  pageSize?: number
  // Pagination cursor: numeric offset for /cms/list, timestamp key for /list* (categories included),
  // class id for /list/popular, `<datePublished>_<classId>` for /list/year.
  nextKey?: string
  // When true, restricts results to Plus-reading titles via the upstream `library` flag.
  isLibrary?: boolean
}

// Only `/list` reads `keyword`, narrowing to books that carry it as an exact keyword.
interface BookstoreBookListingFetchOptions extends BookstoreListingFetchOptions {
  keyword?: string
}

// Only `/list/genre` reads these; `pickTagIds` are the CMS tags whose books lead page 1.
interface BookstoreGenreListingFetchOptions extends BookstoreListingFetchOptions {
  genres?: ReadonlyArray<string>
  pickTagIds?: ReadonlyArray<string>
}

// Kept off the shared options bag: only this listing narrows by filter, and a `filter` the
// other fetchers silently drop would pass an unfiltered list off as a filtered one.
interface BookstorePopularListingFetchOptions extends BookstoreListingFetchOptions {
  filter?: typeof BOOKSTORE_FREE_LIST_TYPE
}

function normalizeCMSTag(tag: {
  id: string
  name?: { zh?: string, en?: string }
  description?: { zh?: string, en?: string }
  isPublic?: boolean
  isForLibrary?: boolean
  isForStore?: boolean
  isConditional?: boolean
  order?: string
}): BookstoreCMSTag {
  return {
    id: tag.id,
    name: { zh: tag.name?.zh || '', en: tag.name?.en || '' },
    description: { zh: tag.description?.zh || '', en: tag.description?.en || '' },
    isPublic: !!tag.isPublic,
    isForLibrary: !!tag.isForLibrary,
    isForStore: !!tag.isForStore,
    isConditional: !!tag.isConditional,
  }
}

function getCheapestListedPrice(prices: NFTBookPrice[] = []) {
  return prices
    .filter(p => !p.isUnlisted && typeof p.price === 'number')
    .reduce<NFTBookPrice | undefined>(
      (min, p) => (min === undefined || (p.price as number) < (min.price as number) ? p : min),
      undefined,
    )
}

function normalizeBookListingToProduct(book: NFTBookListingInfo): BookstoreCMSProduct {
  const cheapest = getCheapestListedPrice(book.prices)
  return {
    id: book.classId || book.id || '',
    classId: book.classId,
    title: book.name,
    imageUrl: book.productImageUrl,
    locales: book.inLanguage ? [book.inLanguage] : undefined,
    isDRMFree: book.hideDownload === false,
    isAdultOnly: book.isAdultOnly || undefined,
    restrictedTerritories: book.restrictedTerritories?.length ? book.restrictedTerritories : undefined,
    // Read by the For You scorer to drop non-NFT products; the grid resolves its own listing.
    productType: getIsNonNFTProduct(book.productType) ? book.productType : undefined,
    isPlusReadingEnabled: book.isPlusReadingEnabled ?? undefined,
    minPrice: book.minPrice ?? cheapest?.price,
    minPriceInDecimalByCurrency: cheapest?.priceInDecimalByCurrency,
    timestamp: book.timestamp,
    genre: book.genre || undefined,
    authorName: getBookEntityName(book.author) || undefined,
    keywords: filterMeaningfulKeywords(book.keywords),
  }
}

export async function fetchBookstoreCMSTagsForAll(): Promise<FetchBookstoreCMSTagsResponseData> {
  const fetch = getLikeCoinAPIFetch()
  const { list } = await fetch<NFTBookCMSTagsResponse>(`${BOOKSTORE_API_BASE_PATH}/cms/tags`)
  return { records: (list || []).map(normalizeCMSTag) }
}

export async function fetchBookstoreCMSTagById(tagId: string): Promise<BookstoreCMSTag | undefined> {
  const fetch = getLikeCoinAPIFetch()
  try {
    const tag = await fetch<Parameters<typeof normalizeCMSTag>[0]>(
      `${BOOKSTORE_API_BASE_PATH}/cms/tags/${encodeURIComponent(tagId)}`,
    )
    return normalizeCMSTag(tag)
  }
  catch (error) {
    if (error instanceof FetchError && error.statusCode === 404) return undefined
    throw error
  }
}

export async function fetchBookstoreCMSProductsByTagId(
  tagId: string,
  {
    pageSize = MAX_BOOKSTORE_PAGE_SIZE,
    nextKey: offset,
    isLibrary = false,
  }: BookstoreListingFetchOptions = {},
): Promise<FetchBookstoreCMSProductsResponseData> {
  const fetch = getLikeCoinAPIFetch()
  const { list, nextOffset } = await fetch<NFTBookListResponse>(`${BOOKSTORE_API_BASE_PATH}/cms/list`, {
    query: {
      tag: tagId,
      limit: pageSize,
      offset: offset ? Number(offset) : undefined,
      library: isLibrary ? '1' : undefined,
    },
  })
  return {
    records: (list || []).map(normalizeBookListingToProduct),
    offset: typeof nextOffset === 'number' ? String(nextOffset) : undefined,
    hasMore: typeof nextOffset === 'number',
  }
}

export async function fetchBookstoreBookListing(
  path: string,
  {
    pageSize = MAX_BOOKSTORE_PAGE_SIZE,
    nextKey: key,
    isLibrary = false,
    keyword,
    genres,
    pickTagIds,
  }: BookstoreBookListingFetchOptions & BookstoreGenreListingFetchOptions = {},
): Promise<FetchBookstoreCMSProductsResponseData> {
  const fetch = getLikeCoinAPIFetch()
  const { list, nextKey } = await fetch<NFTBookListResponse>(path, {
    query: {
      limit: pageSize,
      key: key ? Number(key) : undefined,
      library: isLibrary ? '1' : undefined,
      keyword,
      // Sent as repeated params, since a genre name can hold a comma.
      genre: genres,
      pick: pickTagIds,
    },
  })
  return {
    records: (list || []).map(normalizeBookListingToProduct),
    offset: typeof nextKey === 'number' ? String(nextKey) : undefined,
    hasMore: typeof nextKey === 'number',
  }
}

export function fetchBookCategoryPage(
  tag: BookCategoryTag,
  opts: BookstoreListingFetchOptions & Pick<BookstoreGenreListingFetchOptions, 'pickTagIds'>,
) {
  return fetchBookstoreBookListing(BOOK_CATEGORY_LIST_PATH, { ...opts, genres: tag.genres })
}

// Kept separate from fetchBookstoreBookListing rather than merged behind a flag: that
// one coerces the cursor with `Number(key)`, which silently parses a class id as hex
// (`Number('0x1a') === 26`). The dialects must not share a code path.
async function fetchStringCursorListing(
  path: string,
  {
    pageSize = MAX_BOOKSTORE_PAGE_SIZE,
    nextKey: key,
    isLibrary = false,
  }: BookstoreListingFetchOptions,
  params: Record<string, string | undefined>,
): Promise<FetchBookstoreCMSProductsResponseData> {
  const fetch = getLikeCoinAPIFetch()
  const { list, nextKey } = await fetch<NFTBookStringCursorListResponse>(path, {
    query: {
      limit: pageSize,
      key,
      library: isLibrary ? '1' : undefined,
      ...params,
    },
  })
  return {
    records: (list || []).map(normalizeBookListingToProduct),
    offset: nextKey || undefined,
    hasMore: !!nextKey,
  }
}

export function fetchBookstorePopularListing(
  path: string,
  { filter, ...opts }: BookstorePopularListingFetchOptions = {},
): Promise<FetchBookstoreCMSProductsResponseData> {
  return fetchStringCursorListing(path, opts, { filter })
}

export function fetchBookstoreYearListing(
  year: string,
  opts: BookstoreListingFetchOptions = {},
): Promise<FetchBookstoreCMSProductsResponseData> {
  return fetchStringCursorListing(YEAR_LIST_PATH, opts, { year })
}

// The upstream API rejects a cursor that is malformed or belongs to another year.
export function checkIsYearListingCursor(cursor: string, year: string): boolean {
  return cursor.startsWith(year) && /_[a-zA-Z0-9]+$/.test(cursor)
}

// Parse a `<name>=1` query flag, such as `library=1` or `category=1`.
export function parseQueryFlag(value: string | string[] | undefined): boolean {
  return (Array.isArray(value) ? value[0] : value) === '1'
}

// Parse the `library=1` query flag shared by the store listing endpoints.
export function parseIsLibraryQuery(library: string | string[] | undefined): boolean {
  return parseQueryFlag(library)
}

// Parse a raw `limit` query value into a valid page size. An invalid/missing/empty
// limit falls back to the max, while `limit=0` clamps to 1 (not the max — `0 || max`
// would have swallowed it). `limit=` alone is treated as missing so it doesn't slip
// through as Number('')=0.
export function parseBookstorePageSize(limit: string | string[] | undefined): number {
  const raw = Array.isArray(limit) ? limit[0] : limit
  const limitNum = raw === undefined || raw === '' ? NaN : Number(raw)
  return Number.isFinite(limitNum)
    ? Math.min(Math.max(1, Math.floor(limitNum)), MAX_BOOKSTORE_PAGE_SIZE)
    : MAX_BOOKSTORE_PAGE_SIZE
}

/**
 * Drops the fields the For You scorer reads off candidate products. Nothing in
 * the UI renders them, and carrying them adds ~24% to a gzipped listing page,
 * so they stay server-side: strip at every boundary that responds to a client.
 */
export function stripRecommendationMetadata(
  result: FetchBookstoreCMSProductsResponseData,
): FetchBookstoreCMSProductsResponseData {
  return {
    ...result,
    records: result.records.map(({ genre, authorName, keywords, ...record }) => record),
  }
}

export async function respondWithBookstoreAPI(
  event: H3Event,
  fetcher: (opts: BookstoreListingFetchOptions) => Promise<FetchBookstoreCMSProductsResponseData>,
  {
    notFoundStatusCode = 404,
    notFoundStatusMessage = 'NOT_FOUND',
    validateCursor,
  }: {
    notFoundStatusCode?: number
    notFoundStatusMessage?: string
    // Fetchers whose cursor isn't a number supply their own format check, so junk is
    // rejected before it reaches the upstream API or the cached response below.
    validateCursor?: (cursor: string) => boolean
  } = {},
) {
  const query = getQuery(event)
  const offsetRaw = Array.isArray(query.offset) ? query.offset[0] : query.offset
  const pageSize = parseBookstorePageSize(query.limit as string | string[] | undefined)
  const isLibrary = parseIsLibraryQuery(query.library as string | string[] | undefined)
  // Default to a non-negative integer offset; treat 0 the same as omitted so page-1 stays cacheable.
  let nextKey: string | undefined
  if (offsetRaw !== undefined && offsetRaw !== '') {
    if (validateCursor) {
      if (!validateCursor(offsetRaw)) {
        throw createError({ statusCode: 400, statusMessage: 'INVALID_OFFSET' })
      }
      nextKey = offsetRaw
    }
    else {
      const offsetNum = Number(offsetRaw)
      if (!Number.isInteger(offsetNum) || offsetNum < 0) {
        throw createError({ statusCode: 400, statusMessage: 'INVALID_OFFSET' })
      }
      nextKey = offsetNum === 0 ? undefined : String(offsetNum)
    }
  }
  try {
    const result = await fetcher({ pageSize, nextKey, isLibrary })
    setHeader(event, 'cache-control', 'public, max-age=60')
    return stripRecommendationMetadata(result)
  }
  catch (error) {
    if (error instanceof FetchError && error.statusCode === 404) {
      throw createError({ statusCode: notFoundStatusCode, statusMessage: notFoundStatusMessage })
    }
    console.error(error)
    throw createError({ statusCode: 500, statusMessage: 'UNEXPECTED_ERROR' })
  }
}
