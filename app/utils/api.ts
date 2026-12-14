import { withQuery } from 'ufo'

import { MAX_BOOKSTORE_PAGE_SIZE } from '~~/shared/utils/bookstore'
import type { CollectiveBookNFT, CollectiveBookNFTsQueryOptions, CollectivePaginationResponse } from '~~/shared/utils/collective-indexer'

/**
 * Shared client for first-party `/api/*` Nitro routes, with the
 * method-aware retry policy from `createRetryingFetch` (idempotent
 * GET/HEAD retry twice on a `<no response>`; payload methods opt in
 * via an explicit `retry`).
 */
// Bound wedged requests (see createRetryingFetch) so awaits that gate loading
// state — e.g. the bookshelf spinner — can't hang forever.
const API_BASE_URL = '/api'

export const apiFetch = createRetryingFetch({ baseURL: API_BASE_URL, timeout: API_FETCH_TIMEOUT_MS })

/**
 * Fetches the staking book listing through our same-origin `/api/store/staking-books`
 * proxy instead of hitting the collective indexer directly. iOS WKWebView can wedge
 * a poisoned connection on cross-origin fetches ("Load failed: <no response>"); routing
 * through our origin keeps the cross-origin hop server-side and lets page 1 be cached.
 */
export function fetchStakingBookNFTs({
  sortBy = 'staked_amount',
  sortOrder = 'desc',
  limit = 100,
  key,
}: {
  sortBy?: NonNullable<CollectiveBookNFTsQueryOptions['sort_by']>
  sortOrder?: NonNullable<CollectiveBookNFTsQueryOptions['sort_order']>
  limit?: number
  key?: string | number
} = {}) {
  return apiFetch<CollectivePaginationResponse<CollectiveBookNFT>>('/store/staking-books', {
    query: {
      sort_by: sortBy,
      sort_order: sortOrder,
      limit,
      key,
    },
  })
}

const STORE_PRODUCTS_PATH = '/store/products'

export interface BookstoreCMSProductsQueryOptions {
  offset?: string
  limit?: number
  ts?: number
  isLibrary?: boolean
}

function getBookstoreCMSProductsQuery(tagId: string, {
  offset,
  limit = MAX_BOOKSTORE_PAGE_SIZE,
  ts,
  isLibrary = false,
}: BookstoreCMSProductsQueryOptions = {}) {
  return {
    tag: tagId,
    offset,
    limit,
    ts,
    library: isLibrary ? '1' : undefined,
  }
}

/**
 * Href for the listing preload link. The browser only reuses a preload when its URL
 * matches the request byte for byte, so this shares the query builder with the fetch
 * below and serialises it with the same `withQuery` ofetch applies to `query`.
 */
export function getBookstoreCMSProductsPreloadHref(tagId: string, options: BookstoreCMSProductsQueryOptions = {}) {
  return withQuery(`${API_BASE_URL}${STORE_PRODUCTS_PATH}`, getBookstoreCMSProductsQuery(tagId, options))
}

export function fetchBookstoreCMSProductsByTagId(tagId: string, options: BookstoreCMSProductsQueryOptions = {}) {
  return apiFetch<FetchBookstoreCMSProductsResponseData>(STORE_PRODUCTS_PATH, {
    query: getBookstoreCMSProductsQuery(tagId, options),
  })
}

// Authed personalized feed; a single fixed page (no offset pagination).
export function fetchBookstoreForYouProducts({
  limit,
  seed,
  isLibrary = false,
}: {
  limit?: number
  seed?: string
  isLibrary?: boolean
} = {}) {
  return apiFetch<FetchBookstoreForYouResponseData>('/store/for-you', {
    query: {
      limit,
      seed,
      library: isLibrary ? '1' : undefined,
    },
    // Opted out of the shared retry policy: the endpoint is uncached and its
    // recompute is expensive, and aborting the client doesn't stop the handler —
    // so a retry stacks a second full compute on a server already struggling.
    // The listing surfaces a retry button instead, which the reader controls.
    retry: 0,
  })
}

export function fetchBookstoreCMSPublicationsBySearchTerm(searchTerm: string, {
  offset,
  limit = MAX_BOOKSTORE_PAGE_SIZE,
  ts,
  isLibrary = false,
}: {
  offset?: string
  limit?: number
  ts?: number
  isLibrary?: boolean
} = {}) {
  return apiFetch<FetchBookstoreCMSProductsResponseData>('/store/search', {
    query: {
      q: searchTerm,
      offset,
      limit,
      ts,
      library: isLibrary ? '1' : undefined,
    },
  })
}

export function fetchBookstoreCMSPublicationsByGenre(genre: string, {
  offset,
  limit = MAX_BOOKSTORE_PAGE_SIZE,
  ts,
  isLibrary = false,
}: {
  offset?: string
  limit?: number
  ts?: number
  isLibrary?: boolean
} = {}) {
  return apiFetch<FetchBookstoreCMSProductsResponseData>('/store/genre', {
    query: {
      q: genre,
      offset,
      limit,
      ts,
      library: isLibrary ? '1' : undefined,
    },
  })
}

export function fetchBookstoreCMSPublicationsByKeyword(keyword: string, {
  offset,
  limit = MAX_BOOKSTORE_PAGE_SIZE,
  ts,
  isLibrary = false,
}: {
  offset?: string
  limit?: number
  ts?: number
  isLibrary?: boolean
} = {}) {
  return apiFetch<FetchBookstoreCMSProductsResponseData>('/store/keyword', {
    query: {
      keyword,
      offset,
      limit,
      ts,
      library: isLibrary ? '1' : undefined,
    },
  })
}

export function fetchBookstoreCMSPublicationsByYear(year: string, {
  offset,
  limit = MAX_BOOKSTORE_PAGE_SIZE,
  ts,
  isLibrary = false,
}: {
  offset?: string
  limit?: number
  ts?: number
  isLibrary?: boolean
} = {}) {
  return apiFetch<FetchBookstoreCMSProductsResponseData>('/store/year', {
    query: {
      year,
      offset,
      limit,
      ts,
      library: isLibrary ? '1' : undefined,
    },
  })
}

export function fetchBookstoreCMSTagsForAll() {
  return apiFetch<FetchBookstoreCMSTagsResponseData>('/store/tags')
}

export function fetchBookstoreCMSTagById(tagId: string) {
  return apiFetch<BookstoreCMSTag>(`/store/tags/${tagId}`)
}

export function getEncryptedArweaveLinkAPIEndpoint() {
  const config = useRuntimeConfig()
  return `${config.public.likeCoinAPIEndpoint}/arweave/v2/link`
}

export function fetchBookstoreCategoryProducts({
  group,
  genre,
  offset,
  isAfterFirstPage = false,
  isLibrary = false,
  limit = MAX_BOOKSTORE_PAGE_SIZE,
}: {
  group: string
  genre?: string
  offset?: string
  // Page 2 without a cursor: page 1 came from a cache whose cursor expired.
  isAfterFirstPage?: boolean
  isLibrary?: boolean
  limit?: number
}) {
  return apiFetch<FetchBookstoreCMSProductsResponseData>('/store/category', {
    query: {
      group,
      genre: genre || undefined,
      offset,
      after_first: !offset && isAfterFirstPage ? '1' : undefined,
      limit,
      library: isLibrary ? '1' : undefined,
    },
  })
}

export function fetchBookstoreCategoryCounts() {
  return apiFetch<{ counts: Record<string, number> }>('/store/category-counts')
}
