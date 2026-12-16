import { FetchError } from 'ofetch'

import {
  AIRTABLE_OFFSET_STORAGE_BASE,
  AIRTABLE_STORAGE_BASE,
} from '~~/shared/constants/server-cache'
import { getBookstoreScopedKey } from '~~/shared/utils/bookstore'
import { filterMeaningfulKeywords } from '~~/shared/utils/recommendation'

interface AirtableCacheEntry<T> {
  records: T[]
  hasMore: boolean
}

// A cold For You compute fans out to ~10 Airtable requests at once against a
// 5 req/s per-base limit, and N concurrent computes multiply that. Sharing one
// in-flight promise per key is the cheapest way to keep the base under quota.
const inflightFetches = new Map<string, Promise<{ records: unknown[], offset?: string }>>()

function fetchAirtableOnce<T>(
  cacheKey: string,
  fetcher: () => Promise<{ records: T[], offset?: string }>,
): Promise<{ records: T[], offset?: string }> {
  const inflight = inflightFetches.get(cacheKey)
  if (inflight) return inflight as Promise<{ records: T[], offset?: string }>

  const pending = fetcher().finally(() => {
    inflightFetches.delete(cacheKey)
  })
  inflightFetches.set(cacheKey, pending as Promise<{ records: unknown[], offset?: string }>)
  return pending
}

/**
 * Dual-TTL cache for Airtable paginated responses.
 * Records and hasMore are cached together with a long TTL; the offset cursor is
 * cached separately with a short one. When the offset expires, cached records
 * are still served with hasMore to signal the client should refresh page 1 for
 * a new cursor.
 *
 * The two TTLs come from separate storage mounts (see nuxt.config.ts): unstorage
 * drivers take ttl from their constructor and ignore per-call options. Records
 * and hasMore share one key so eviction can never strand one without the other.
 */
export async function fetchWithAirtableCache<T>(
  cacheKey: string,
  fetcher: () => Promise<{ records: T[], offset?: string }>,
): Promise<{ records: T[], offset?: string, hasMore: boolean }> {
  const storage = useStorage(AIRTABLE_STORAGE_BASE)
  const offsetStorage = useStorage(AIRTABLE_OFFSET_STORAGE_BASE)
  const recordsKey = `${cacheKey}:records`
  const offsetKey = `${cacheKey}:offset`

  const [cached, cachedOffset] = await Promise.all([
    storage.getItem<AirtableCacheEntry<T>>(recordsKey),
    offsetStorage.getItem<string>(offsetKey),
  ])

  if (cached) {
    return {
      records: cached.records,
      offset: cachedOffset ?? undefined,
      hasMore: cached.hasMore,
    }
  }

  const result = await fetchAirtableOnce(cacheKey, fetcher)
  const hasMore = !!result.offset

  // Fire-and-forget cache writes
  const logCacheError = (key: string) => (err: unknown) => console.error(`[airtable-cache] failed to write ${key}:`, err)
  storage.setItem(recordsKey, { records: result.records, hasMore }).catch(logCacheError(recordsKey))
  if (result.offset) {
    offsetStorage.setItem(offsetKey, result.offset).catch(logCacheError(offsetKey))
  }

  return { ...result, hasMore }
}

export function getAirtableCMSFetch() {
  const config = useRuntimeConfig()
  // ofetch already retries 429 (and 5xx) once on GET by default; narrowing
  // retryStatusCodes here would silently drop the rest.
  return $fetch.create({
    baseURL: `https://api.airtable.com/v0/${config.public.airtableCMSBaseId}`,
    headers: {
      Authorization: `Bearer ${config.airtableAPISecret}`,
    },
  })
}

export function createAirtableListingError(error: unknown) {
  if (error instanceof FetchError) {
    const { statusCode: code, data } = error
    const type = data?.error?.type
    if (code === 401 && type === 'AUTHENTICATION_REQUIRED') {
      return createError({
        status: 401,
        message: 'INVALID_API_SECRET',
      })
    }
    if (code === 422) {
      return createError({
        status: 422,
        message: 'OFFSET_EXPIRED',
      })
    }
  }
  console.error(error)
  return createError({
    statusCode: 500,
    statusMessage: 'UNEXPECTED_ERROR',
  })
}

export interface FetchAirtableCMSProductsByTagIdResponseData {
  records: Array<{
    id: string
    createdTime: string
    fields: {
      'Key'?: string
      'Publications'?: string[]
      'Liker Land URL'?: string[]
      'Image'?: Array<{
        id: string
        width: number
        height: number
        url: string
        filename: string
        size: number
        type: string
        thumbnails?: {
          small?: {
            url: string
            width: number
            height: number
          }
          large?: {
            url: string
            width: number
            height: number
          }
          full?: {
            url: string
            width: number
            height: number
          }
        }
      }>
      'Names'?: string[]
      'Locales'?: string[]
      'IDs'?: string[]
      'Image URLs'?: string[]
      'Publication Count'?: number
      'ID'?: string
      'Image URL'?: string
      'Name'?: string
      'Min Price'?: number
      'Min Price HKD'?: number
      'Min Price TWD'?: number
      'Listing Date'?: string[]
      'Timestamp'?: number
      'DRM-free'?: boolean | number // boolean in Publications table, number (0 = false, 1 = true) in Products table
      'Sales Count'?: number
      'Chain'?: string[]
      'Calculation'?: boolean
      'Adult Only'?: boolean
      'In Library'?: boolean
      'Author'?: string
      'Genre'?: string
      'Keywords Text'?: string
    }
  }>
  offset?: string
}

const SEARCH_FIELDS = [
  'Name',
  'Description',
  'Owner Name',
  'Author',
  'Publisher',
  'Keywords Text',
  'Genre',
]

// Backslash escapes the next character in a formula string, so a trailing one
// would swallow the closing quote and make Airtable reject the formula.
function escapeFormulaString(value: string) {
  return value.replace(/[\\"]/g, '\\$&')
}

// Shared by JS and Airtable's RE2; \p{Z} catches the full-width space that RE2's \s misses,
// and \p{So} catches box-drawing dashes like ── used as title separators.
// Tildes are \p{Sm} but often separate subtitles; the rest of \p{Sm} is kept for terms like C++.
const SEARCH_IGNORED_CHARS_PATTERN = '[\\p{P}\\p{Z}\\p{So}\\s~～]+'
const SEARCH_IGNORED_CHARS_REGEX = new RegExp(SEARCH_IGNORED_CHARS_PATTERN, 'gu')
const SEARCH_IGNORED_CHARS_FORMULA_PATTERN = escapeFormulaString(SEARCH_IGNORED_CHARS_PATTERN)

function stripSearchIgnoredChars(value: string) {
  return value.toLowerCase().replace(SEARCH_IGNORED_CHARS_REGEX, '')
}

// NFKC folds full-width letters and digits to half-width.
export function normalizeSearchTerm(searchTerm: string) {
  return stripSearchIgnoredChars(searchTerm.normalize('NFKC'))
}

export function getFormulaForSearchTerm(searchTerm: string) {
  // Fields are not NFKC-folded, so also try the unfolded term to keep matching full-width text stored as-is.
  const normalizedTerms = [...new Set([normalizeSearchTerm(searchTerm), stripSearchIgnoredChars(searchTerm)])]
    .filter(Boolean)
  // A punctuation-only term normalizes to empty, which SEARCH would match against every record.
  const formulas = normalizedTerms.length
    ? normalizedTerms.flatMap(term => SEARCH_FIELDS.map(
        field => `IF(SEARCH("${escapeFormulaString(term)}", REGEX_REPLACE(LOWER({${field}}), "${SEARCH_IGNORED_CHARS_FORMULA_PATTERN}", "")), 1)`,
      ))
    : SEARCH_FIELDS.map(
        field => `IF(SEARCH("${escapeFormulaString(searchTerm.toLowerCase())}", LOWER({${field}})), 1)`,
      )
  const formula = `OR(${formulas.join(', ')})`
  return formula
}

function getScopedSearchFormula(formula: string, { isLibrary = false, isLibraryExcluded = false } = {}) {
  if (isLibrary) return `AND({In Library}, ${formula})`
  if (isLibraryExcluded) return `AND(NOT({In Library}), ${formula})`
  return formula
}

// Airtable stores per-currency "Min Price <CODE>" columns in major units
// (e.g. HKD/TWD dollars). Convert to the minor-unit override shape the client
// price resolver expects.
function normalizeMinPriceInDecimalByCurrency(
  fields: FetchAirtableCMSProductsByTagIdResponseData['records'][number]['fields'],
): BookPriceInDecimalByCurrency | undefined {
  const result: BookPriceInDecimalByCurrency = {}
  const hkd = fields['Min Price HKD']
  const twd = fields['Min Price TWD']
  if (typeof hkd === 'number' && hkd > 0) result.hkd = Math.round(hkd * 100)
  if (typeof twd === 'number' && twd > 0) result.twd = Math.round(twd * 100)
  return Object.keys(result).length ? result : undefined
}

// "Keywords Text" is a flat string whose delimiter is inconsistent across rows —
// commas (with or without spaces) and ideographic enumeration marks both appear.
function parseAirtableKeywordsText(keywordsText?: string): string[] {
  return filterMeaningfulKeywords((keywordsText || '').split(/[,，;；、]/))
}

function normalizeProductRecord({ id, fields }: FetchAirtableCMSProductsByTagIdResponseData['records'][number]): BookstoreCMSProduct {
  const classIds = fields.IDs
  const isMultiple = classIds && classIds.length > 1
  return {
    id,
    classId: fields.ID,
    classIds: isMultiple ? classIds : undefined,
    title: fields.Name,
    titles: isMultiple ? fields.Names : undefined,
    imageUrl: fields['Image URL'],
    imageUrls: isMultiple ? fields['Image URLs'] : undefined,
    locales: fields.Locales,
    isDRMFree: !!fields['DRM-free'],
    isAdultOnly: !!fields['Adult Only'] || undefined,
    isPlusReadingEnabled: !!fields['In Library'],
    isMultiple: isMultiple ? true : undefined,
    minPrice: fields['Min Price'],
    minPriceInDecimalByCurrency: normalizeMinPriceInDecimalByCurrency(fields),
    timestamp: fields.Timestamp,
    genre: fields.Genre || undefined,
    authorName: fields.Author || undefined,
    keywords: parseAirtableKeywordsText(fields['Keywords Text']),
  }
}

interface FetchAirtableCMSPublicationsOptions {
  pageSize?: number
  offset?: string
  isLibrary?: boolean
}

async function fetchAirtableCMSPublicationsByFormula(
  filterByFormula: string,
  { pageSize, offset, sort }: {
    pageSize: number
    offset?: string
    sort?: { field: string, direction: 'asc' | 'desc' }
  },
): Promise<FetchBookstoreCMSProductsResponseData> {
  const config = useRuntimeConfig()
  const fetch = getAirtableCMSFetch()
  // A long formula, such as a search one, can pass Airtable's 16k URL limit, so send it in a POST body;
  // ofetch skips retries for POST by default, but this read is as safe to retry as a GET.
  const results = await fetch<FetchAirtableCMSProductsByTagIdResponseData>(
    `/${config.public.airtableCMSPublicationsTableId}/listRecords`,
    {
      method: 'POST',
      body: {
        view: 'search',
        pageSize,
        filterByFormula,
        offset,
        ...(sort && { sort: [sort] }),
      },
      retry: 1,
    },
  )

  return {
    records: results.records.map(normalizeProductRecord),
    offset: results.offset,
  }
}

export async function fetchAirtableCMSPublicationsBySearchTerm(
  searchTerm: string,
  {
    pageSize = 100,
    offset,
    isLibrary = false,
    isLibraryExcluded = false,
  }: FetchAirtableCMSPublicationsOptions & { isLibraryExcluded?: boolean } = {},
): Promise<FetchBookstoreCMSProductsResponseData> {
  const filterByFormula = getScopedSearchFormula(getFormulaForSearchTerm(searchTerm), { isLibrary, isLibraryExcluded })
  return fetchAirtableCMSPublicationsByFormula(filterByFormula, { pageSize, offset })
}

// Marks an offset as belonging to the store pass, so one opaque cursor
// walks the library matches first and then the rest of the store.
// A bare `store:` prefix starts the store pass from page 1.
const STORE_PASS_OFFSET_PREFIX = 'store:'

// Library search lists Plus-reading matches first, then the other store books.
export async function fetchAirtableCMSPublicationsBySearchTermLibraryFirst(
  searchTerm: string,
  { pageSize = 100, offset }: Omit<FetchAirtableCMSPublicationsOptions, 'isLibrary'> = {},
): Promise<FetchBookstoreCMSProductsResponseData> {
  const isStorePass = offset?.startsWith(STORE_PASS_OFFSET_PREFIX) ?? false
  const storeOffset = isStorePass
    ? offset!.slice(STORE_PASS_OFFSET_PREFIX.length) || undefined
    : undefined

  let libraryRecords: BookstoreCMSProduct[] = []
  let storePageSize = pageSize
  if (!isStorePass) {
    const libraryResult = await fetchAirtableCMSPublicationsBySearchTerm(searchTerm, { pageSize, offset, isLibrary: true })
    if (libraryResult.offset) return libraryResult
    libraryRecords = libraryResult.records
    storePageSize = pageSize - libraryRecords.length
    if (storePageSize <= 0) {
      return {
        records: libraryRecords,
        offset: STORE_PASS_OFFSET_PREFIX,
      }
    }
  }

  // Fill the rest of the page from the store pass,
  // so the final library page stays within pageSize and an empty first page still returns hits.
  const storeResult = await fetchAirtableCMSPublicationsBySearchTerm(searchTerm, {
    pageSize: storePageSize,
    offset: storeOffset,
    isLibraryExcluded: true,
  })
  return {
    records: [...libraryRecords, ...storeResult.records],
    offset: storeResult.offset ? `${STORE_PASS_OFFSET_PREFIX}${storeResult.offset}` : undefined,
  }
}

export function sanitizeAirtableGenre(genre: string): string {
  return genre.replaceAll('"', '')
}

// Cache key for a genre listing's first page. Shared by /api/store/genre and the
// for-you candidate pools so both hit the same cached records; keep in one place
// so the formats can't silently drift apart.
export function getGenreListingCacheKey(genre: string, pageSize: number, isLibrary: boolean): string {
  return getBookstoreScopedKey(`genre:${sanitizeAirtableGenre(genre)}:${pageSize}`, isLibrary)
}

export async function fetchAirtableCMSPublicationsByGenre(
  genre: string,
  {
    pageSize = 100,
    offset,
    isLibrary = false,
  }: FetchAirtableCMSPublicationsOptions = {},
): Promise<FetchBookstoreCMSProductsResponseData> {
  const filterByFormula = getScopedSearchFormula(`{Genre}="${sanitizeAirtableGenre(genre)}"`, { isLibrary })
  return fetchAirtableCMSPublicationsByFormula(filterByFormula, { pageSize, offset })
}

// A group listing spans several genres; one genre keeps the single-genre formula.
// No genres means the books that have none.
export function getFormulaForGenres(genres: ReadonlyArray<string>): string {
  if (!genres.length) return 'NOT({Genre})'
  const conditions = genres.map(genre => `{Genre}="${sanitizeAirtableGenre(genre)}"`)
  return conditions.length === 1 ? conditions[0]! : `OR(${conditions.join(', ')})`
}

// Class ids are matched lowercased, since CMS lists and Airtable may differ in case.
export function getFormulaForClassIds(classIds: ReadonlyArray<string>): string {
  const conditions = classIds
    .filter(classId => /^0x[0-9a-fA-F]+$/.test(classId))
    .map(classId => `LOWER({ID})="${classId.toLowerCase()}"`)
  if (!conditions.length) return 'FALSE()'
  return conditions.length === 1 ? conditions[0]! : `OR(${conditions.join(', ')})`
}

export async function fetchAirtableCMSPublicationsByGenres(
  genres: ReadonlyArray<string>,
  {
    pageSize = 100,
    offset,
    isLibrary = false,
    classIds,
  }: FetchAirtableCMSPublicationsOptions & { classIds?: ReadonlyArray<string> } = {},
): Promise<FetchBookstoreCMSProductsResponseData> {
  const genreFormula = getFormulaForGenres(genres)
  const formula = classIds ? `AND(${genreFormula}, ${getFormulaForClassIds(classIds)})` : genreFormula
  const filterByFormula = getScopedSearchFormula(formula, { isLibrary })
  return fetchAirtableCMSPublicationsByFormula(filterByFormula, { pageSize, offset })
}

// Airtable has no count API, so walk the search view reading only the Genre field.
// Bounded by page count so a stuck cursor can't loop forever.
const GENRE_COUNT_MAX_PAGES = 100

export async function fetchAirtableCMSGenreCounts(): Promise<Record<string, number>> {
  const config = useRuntimeConfig()
  const fetch = getAirtableCMSFetch()
  const counts: Record<string, number> = {}
  let offset: string | undefined
  for (let page = 0; page < GENRE_COUNT_MAX_PAGES; page += 1) {
    const results = await fetch<FetchAirtableCMSProductsByTagIdResponseData>(
      `/${config.public.airtableCMSPublicationsTableId}/listRecords`,
      {
        method: 'POST',
        body: {
          view: 'search',
          pageSize: 100,
          fields: ['Genre'],
          filterByFormula: '{Genre}',
          offset,
        },
        retry: 1,
      },
    )
    for (const { fields } of results.records) {
      if (fields.Genre) counts[fields.Genre] = (counts[fields.Genre] || 0) + 1
    }
    if (!results.offset || results.offset === offset) break
    offset = results.offset
  }
  return counts
}

export async function fetchAirtableCMSPublicationsByYear(
  year: string,
  {
    pageSize = 100,
    offset,
    isLibrary = false,
  }: FetchAirtableCMSPublicationsOptions = {},
): Promise<FetchBookstoreCMSProductsResponseData> {
  const filterByFormula = getScopedSearchFormula(`AND({Published Date}, YEAR({Published Date})=${Number(year)})`, { isLibrary })
  return fetchAirtableCMSPublicationsByFormula(filterByFormula, {
    pageSize,
    offset,
    sort: { field: 'Published Date', direction: 'desc' },
  })
}
