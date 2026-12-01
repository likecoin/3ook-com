import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as v from 'valibot'

import { StoreYearQuerySchema } from '~~/server/schemas/store'
import { fetchAirtableCMSPublicationsByYear } from '~~/server/utils/airtable'

const { mockFetch } = vi.hoisted(() => ({ mockFetch: vi.fn() }))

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

describe('fetchAirtableCMSPublicationsByYear', () => {
  beforeEach(() => {
    mockFetch.mockReset()
    mockFetch.mockResolvedValue({
      records: [{ id: 'rec1', fields: { 'ID': '0xa', 'Name': 'Book', 'In Library': true } }],
      offset: 'itr/rec1',
    })
    vi.spyOn($fetch, 'create').mockReturnValue(mockFetch as unknown as typeof $fetch)
  })

  function getRequest() {
    const [url, options] = mockFetch.mock.calls[0] ?? []
    return { url, method: options?.method, body: options?.body }
  }

  it('lists the books of the year, newest publication first', async () => {
    const result = await fetchAirtableCMSPublicationsByYear('2023', { pageSize: 50, offset: 'itr/rec0' })

    const { url, method, body } = getRequest()
    expect(url).toMatch(/\/listRecords$/)
    expect(method).toBe('POST')
    expect(body).toEqual({
      view: 'search',
      pageSize: 50,
      offset: 'itr/rec0',
      filterByFormula: 'AND({Published Date}, YEAR({Published Date})=2023)',
      sort: [{ field: 'Published Date', direction: 'desc' }],
    })
    expect(result).toMatchObject({ records: [{ classId: '0xa', title: 'Book' }], offset: 'itr/rec1' })
  })

  it('narrows the library listing to Plus-reading books', async () => {
    await fetchAirtableCMSPublicationsByYear('2023', { isLibrary: true })

    expect(getRequest().body.filterByFormula)
      .toBe('AND({In Library}, AND({Published Date}, YEAR({Published Date})=2023))')
  })
})
