import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fetchAirtableCMSPublicationsBySearchTermLibraryFirst } from '~~/server/utils/airtable'

interface MockAirtableListRecordsBody {
  view?: string
  pageSize?: number
  filterByFormula?: string
  offset?: string
}

function makeAirtableRecord(id: string, isLibrary: boolean) {
  return {
    id,
    createdTime: '2026-01-01T00:00:00.000Z',
    fields: {
      'ID': `0x${id}`,
      'Name': `Book ${id}`,
      'Image URL': `https://example.com/${id}.jpg`,
      'In Library': isLibrary,
    },
  }
}

function makeAirtableRecords(prefix: string, count: number, isLibrary: boolean) {
  return Array.from({ length: count }, (_, index) => makeAirtableRecord(`${prefix}${index + 1}`, isLibrary))
}

function createMockAirtableFetcher(libraryCount: number, storeCount: number) {
  const libraryPool = makeAirtableRecords('lib-', libraryCount, true)
  const storePool = makeAirtableRecords('store-', storeCount, false)

  return vi.fn(async (_path: string, options?: { method?: string, body?: MockAirtableListRecordsBody }) => {
    const { pageSize = 100, filterByFormula = '', offset } = options?.body ?? {}
    const isLibraryPass = filterByFormula.startsWith('AND({In Library},')
    const isStorePass = filterByFormula.startsWith('AND(NOT({In Library}),')
    if (!isLibraryPass && !isStorePass) {
      throw new Error(`Unexpected formula: ${filterByFormula}`)
    }

    const pool = isLibraryPass ? libraryPool : storePool
    const prefix = isLibraryPass ? 'lib-off-' : 'store-off-'
    const startIndex = offset
      ? Number(offset.replace(prefix, ''))
      : 0
    const endIndex = startIndex + pageSize
    const records = pool.slice(startIndex, endIndex)
    const nextOffset = endIndex < pool.length ? `${prefix}${endIndex}` : undefined

    return { records, offset: nextOffset }
  })
}

async function collectAllPages(pageSize: number) {
  const pages: Array<{ ids: string[], offset?: string }> = []
  let offset: string | undefined
  for (let i = 0; i < 20; i++) {
    const result = await fetchAirtableCMSPublicationsBySearchTermLibraryFirst('書', { pageSize, offset })
    pages.push({
      ids: result.records.map(record => record.id),
      offset: result.offset,
    })
    if (!result.offset) break
    offset = result.offset
  }
  return pages
}

describe('fetchAirtableCMSPublicationsBySearchTermLibraryFirst', () => {
  let mockAirtableFetch: ReturnType<typeof createMockAirtableFetcher>

  beforeEach(() => {
    mockAirtableFetch = createMockAirtableFetcher(0, 0)
    vi.spyOn($fetch, 'create').mockImplementation(
      () => mockAirtableFetch as unknown as ReturnType<typeof $fetch.create>,
    )
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('caps the first page to pageSize when library hits fall short and continues store pagination without duplicates or gaps', async () => {
    mockAirtableFetch = createMockAirtableFetcher(2, 9)

    const pages = await collectAllPages(5)

    expect(pages.map(page => page.ids)).toEqual([
      ['lib-1', 'lib-2', 'store-1', 'store-2', 'store-3'],
      ['store-4', 'store-5', 'store-6', 'store-7', 'store-8'],
      ['store-9'],
    ])
    expect(pages.every(page => page.ids.length <= 5)).toBe(true)
    expect(pages.at(-1)?.offset).toBeUndefined()
  })

  it('transitions from a multi-page library pass to the store pass without exceeding pageSize', async () => {
    mockAirtableFetch = createMockAirtableFetcher(4, 5)

    const pages = await collectAllPages(3)

    expect(pages.map(page => page.ids)).toEqual([
      ['lib-1', 'lib-2', 'lib-3'],
      ['lib-4', 'store-1', 'store-2'],
      ['store-3', 'store-4', 'store-5'],
    ])
    expect(pages.every(page => page.ids.length <= 3)).toBe(true)
    expect(pages.at(-1)?.offset).toBeUndefined()
  })

  it('defers the store pass to the next page when library hits fill the page exactly', async () => {
    mockAirtableFetch = createMockAirtableFetcher(3, 4)

    const pages = await collectAllPages(3)

    expect(pages[0]).toEqual({
      ids: ['lib-1', 'lib-2', 'lib-3'],
      offset: 'store:',
    })
    expect(pages.map(page => page.ids)).toEqual([
      ['lib-1', 'lib-2', 'lib-3'],
      ['store-1', 'store-2', 'store-3'],
      ['store-4'],
    ])
    expect(pages.every(page => page.ids.length <= 3)).toBe(true)
    expect(pages.at(-1)?.offset).toBeUndefined()
  })

  it('terminates cleanly when library hits fill the page exactly and store has no hits', async () => {
    mockAirtableFetch = createMockAirtableFetcher(3, 0)

    const pages = await collectAllPages(3)

    expect(pages).toEqual([
      { ids: ['lib-1', 'lib-2', 'lib-3'], offset: 'store:' },
      { ids: [], offset: undefined },
    ])
  })

  it('returns store hits on the first page when library has zero hits', async () => {
    mockAirtableFetch = createMockAirtableFetcher(0, 4)

    const pages = await collectAllPages(3)

    expect(pages.map(page => page.ids)).toEqual([
      ['store-1', 'store-2', 'store-3'],
      ['store-4'],
    ])
    expect(pages[0]?.ids.length).toBeGreaterThan(0)
    expect(pages.every(page => page.ids.length <= 3)).toBe(true)
  })

  it('returns an empty page with no offset when neither library nor store has hits', async () => {
    mockAirtableFetch = createMockAirtableFetcher(0, 0)

    const result = await fetchAirtableCMSPublicationsBySearchTermLibraryFirst('書', { pageSize: 5 })

    expect(result).toEqual({ records: [], offset: undefined })
  })

  it('returns combined results in a single page when total hits are within pageSize', async () => {
    mockAirtableFetch = createMockAirtableFetcher(2, 2)

    const result = await fetchAirtableCMSPublicationsBySearchTermLibraryFirst('書', { pageSize: 5 })

    expect(result.records.map(record => record.id)).toEqual(['lib-1', 'lib-2', 'store-1', 'store-2'])
    expect(result.offset).toBeUndefined()
  })

  it('stays compatible with existing library and store offsets', async () => {
    mockAirtableFetch = createMockAirtableFetcher(4, 5)

    const fromLibraryOffset = await fetchAirtableCMSPublicationsBySearchTermLibraryFirst('書', {
      pageSize: 3,
      offset: 'lib-off-3',
    })
    expect(fromLibraryOffset.records.map(record => record.id)).toEqual(['lib-4', 'store-1', 'store-2'])
    expect(fromLibraryOffset.offset).toBe('store:store-off-2')

    mockAirtableFetch.mockClear()

    const fromStoreOffset = await fetchAirtableCMSPublicationsBySearchTermLibraryFirst('書', {
      pageSize: 3,
      offset: 'store:store-off-2',
    })
    expect(mockAirtableFetch).toHaveBeenCalledTimes(1)
    expect(fromStoreOffset.records.map(record => record.id)).toEqual(['store-3', 'store-4', 'store-5'])
    expect(fromStoreOffset.offset).toBeUndefined()
  })
})
