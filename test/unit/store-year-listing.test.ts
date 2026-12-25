import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as v from 'valibot'

import { StoreYearQuerySchema } from '~~/server/schemas/store'
import { checkIsYearListingCursor, fetchBookstoreYearListing } from '~~/server/utils/bookstore'

const { mockFetch } = vi.hoisted(() => ({ mockFetch: vi.fn() }))

vi.mock('~~/shared/utils/api', () => ({ getLikeCoinAPIFetch: () => mockFetch }))

describe('StoreYearQuerySchema', () => {
  it.each([
    ['2023', '2023'],
    [' 2023 ', '2023'],
    [['1999', '2023'], '1999'],
  ])('reads the year from %j', (year, expected) => {
    expect(v.parse(StoreYearQuerySchema, { year }).year).toBe(expected)
  })

  it.each([
    undefined,
    '',
    '23',
    '0050',
    '20233',
    '2e03',
    '-203',
    '二〇二三',
    '2023)',
    '2023, TRUE()',
  ])('rejects a year that is not four digits (%j)', (year) => {
    const result = v.safeParse(StoreYearQuerySchema, { year })
    expect(result.success).toBe(false)
  })
})

describe('fetchBookstoreYearListing', () => {
  beforeEach(() => {
    mockFetch.mockReset()
    mockFetch.mockResolvedValue({ list: [{ classId: '0xa', name: 'Book' }], nextKey: '2023-07-01_0xa' })
  })

  it('passes the cursor through untouched in both directions', async () => {
    const result = await fetchBookstoreYearListing('2023', { pageSize: 50, nextKey: '2023-12-31_0xb' })

    expect(mockFetch).toHaveBeenCalledWith('/likernft/book/store/list/year', {
      query: { year: '2023', limit: 50, key: '2023-12-31_0xb', library: undefined },
    })
    expect(result).toMatchObject({
      records: [{ classId: '0xa', title: 'Book' }],
      offset: '2023-07-01_0xa',
      hasMore: true,
    })
  })

  it('narrows the library listing to Plus-reading books', async () => {
    await fetchBookstoreYearListing('2023', { isLibrary: true })
    expect(mockFetch.mock.calls[0]?.[1].query.library).toBe('1')
  })

  it('has more after an empty page that carries a cursor', async () => {
    mockFetch.mockResolvedValue({ list: [], nextKey: '2023-07-01_0xa' })
    expect(await fetchBookstoreYearListing('2023')).toEqual({ records: [], offset: '2023-07-01_0xa', hasMore: true })
  })

  it('ends on a null cursor', async () => {
    mockFetch.mockResolvedValue({ list: [{ classId: '0xa' }], nextKey: null })
    expect(await fetchBookstoreYearListing('2023')).toMatchObject({ offset: undefined, hasMore: false })
  })
})

describe('checkIsYearListingCursor', () => {
  it.each([
    '2023-07-01_0xa',
    '2023_0xa',
    '2023-07-01T00:00:00+08:00_0xa',
  ])('accepts %j', (cursor) => {
    expect(checkIsYearListingCursor(cursor, '2023')).toBe(true)
  })

  it.each([
    '2024-07-01_0xa',
    '2023-07-01',
    '2023-07-01_',
    '2023-07-01_a/b',
    'itr/rec1',
    '100',
  ])('rejects %j', (cursor) => {
    expect(checkIsYearListingCursor(cursor, '2023')).toBe(false)
  })
})
