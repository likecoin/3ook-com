import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as v from 'valibot'
import * as h3 from 'h3'

import { StoreSearchQuerySchema } from '~~/server/schemas/store'
import { createValidator } from '~~/server/utils/validation'

const { mockFetchBySearchTerm } = vi.hoisted(() => ({ mockFetchBySearchTerm: vi.fn() }))

describe('StoreSearchQuerySchema', () => {
  it.each([
    ['黃昏未晚', '黃昏未晚'],
    ['　 黃昏未晚\t', '黃昏未晚'],
    [['黃昏未晚 ', '小說'], '黃昏未晚'],
  ])('trims %j to the first search term', (q, expected) => {
    expect(v.parse(StoreSearchQuerySchema, { q }).q).toBe(expected)
  })

  it.each(['', ' ', '  ', '\t', '　', '　 ', [' ', '黃昏未晚']])('rejects a blank search term (%j)', (q) => {
    const result = v.safeParse(StoreSearchQuerySchema, { q })
    expect(result.success).toBe(false)
    expect(result.issues?.[0].message).toBe('SEARCH_TERM_REQUIRED')
  })
})

describe('GET /api/store/search', () => {
  let handler: (event: h3.H3Event) => Promise<unknown>

  function createSearchEvent(query: string) {
    const req = new IncomingMessage(new Socket())
    req.method = 'GET'
    req.url = `/api/store/search?${query}`
    return h3.createEvent(req, new ServerResponse(req))
  }

  beforeAll(async () => {
    vi.stubGlobal('defineEventHandler', (fn: unknown) => fn)
    vi.stubGlobal('getValidatedQuery', h3.getValidatedQuery)
    vi.stubGlobal('createValidator', createValidator)
    vi.stubGlobal('createError', h3.createError)
    vi.stubGlobal('setHeader', h3.setHeader)
    vi.stubGlobal('parseBookstorePageSize', () => 30)
    vi.stubGlobal('stripRecommendationMetadata', (result: unknown) => result)
    vi.stubGlobal('fetchAirtableCMSPublicationsBySearchTerm', mockFetchBySearchTerm)
    vi.stubGlobal('fetchAirtableCMSPublicationsBySearchTermLibraryFirst', mockFetchBySearchTerm)
    handler = (await import('~~/server/api/store/search.get')).default as typeof handler
  })

  afterAll(() => {
    vi.unstubAllGlobals()
  })

  beforeEach(() => {
    mockFetchBySearchTerm.mockReset()
    mockFetchBySearchTerm.mockResolvedValue({ records: [] })
  })

  it.each(['q=%20', 'q=%20%20', 'q=%09', 'q=%E3%80%80', 'q=%E3%80%80%20', 'q='])(
    'responds 400 SEARCH_TERM_REQUIRED for a blank query (%s)',
    async (query) => {
      await expect(handler(createSearchEvent(query))).rejects.toMatchObject({
        statusCode: 400,
        message: 'SEARCH_TERM_REQUIRED',
      })
      expect(mockFetchBySearchTerm).not.toHaveBeenCalled()
    },
  )

  it('searches with the trimmed term', async () => {
    await handler(createSearchEvent('q=%20%E9%BB%83%E6%98%8F%E6%9C%AA%E6%99%9A%E3%80%80'))
    expect(mockFetchBySearchTerm).toHaveBeenCalledWith('黃昏未晚', { pageSize: 30, offset: undefined })
  })
})
