import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  BOOK_CATEGORIES,
  BOOK_CATEGORY_GROUPS,
  getBookCategoryGroupByGenre,
  getBookCategoryGroupBySlug,
  getGenreBySlug,
  getBookCategoryPickTagIds,
  getBookCategoryPickTagIdsForTag,
  getBookCategoryGroupByShelfTagId,
  PILL_BAR_HIDDEN_TAG_IDS,
  getBookCategoryTag,
  getGenreSlug,
  RETIRED_SHELF_REDIRECTS,
} from '~~/shared/constants/book-categories'
import { fetchBookCategoryPage, fetchBookstoreGenreCounts } from '~~/server/utils/bookstore'

const { mockFetch } = vi.hoisted(() => ({ mockFetch: vi.fn() }))

vi.mock('~~/shared/utils/api', () => ({ getLikeCoinAPIFetch: () => mockFetch }))

describe('BOOK_CATEGORY_GROUPS', () => {
  it('puts every genre in exactly one group', () => {
    const grouped = BOOK_CATEGORY_GROUPS.flatMap(group => group.genres as ReadonlyArray<string>)
    expect([...grouped].sort()).toEqual(BOOK_CATEGORIES.map(category => category.value).sort())
  })

  it('gives every group and genre a unique slug', () => {
    const groupSlugs = BOOK_CATEGORY_GROUPS.map(group => group.slug)
    expect(new Set(groupSlugs).size).toBe(groupSlugs.length)
    const genreSlugs = BOOK_CATEGORIES.map(category => getGenreSlug(category.value))
    expect(new Set(genreSlugs).size).toBe(genreSlugs.length)
  })

  it.each([
    ['Mind, Body, Spirit', 'mind-body-spirit'],
    ['Business & Economics', 'business-and-economics'],
    ['Self-Help', 'self-help'],
  ])('slugs %j as %j', (genre, slug) => {
    expect(getGenreSlug(genre)).toBe(slug)
  })

  it('resolves a genre slug only within its own group', () => {
    const history = getBookCategoryGroupBySlug('history-biography')!
    expect(getGenreBySlug(history, 'history')).toBe('History')
    expect(getGenreBySlug(history, 'fiction')).toBeUndefined()
    expect(getBookCategoryGroupByGenre('Poetry')?.slug).toBe('literature')
  })
})

describe('getBookCategoryTag', () => {
  it.each([
    ['history-biography', 'group'],
    ['fiction', 'group'],
    ['poetry', 'genre'],
    ['other', 'other'],
  ])('resolves %j as a %s', (tagId, kind) => {
    expect(getBookCategoryTag(tagId)?.kind).toBe(kind)
  })

  it.each(['', 'popular', 'popular-literature', 'latest-picks'])('leaves %j to the CMS', (tagId) => {
    expect(getBookCategoryTag(tagId)).toBeUndefined()
  })

  it('sends every retired shelf to a category', () => {
    for (const slug of Object.values(RETIRED_SHELF_REDIRECTS)) {
      expect(getBookCategoryTag(slug)?.kind).toBe('group')
    }
  })

  it('keeps the christianity shelf as a page inside religion-philosophy', () => {
    expect(RETIRED_SHELF_REDIRECTS.christianity).toBeUndefined()
    expect(PILL_BAR_HIDDEN_TAG_IDS.has('christianity')).toBe(true)
    expect(getBookCategoryGroupByShelfTagId('christianity')?.slug).toBe('religion-philosophy')
    expect(getBookCategoryGroupByShelfTagId('popular-literature')).toBeUndefined()
  })

  it('reads the dedicated pick tag before the legacy shelves', () => {
    expect(getBookCategoryPickTagIds('society-politics'))
      .toEqual(['picks-society-politics', 'social-and-culture', 'humanity-social-science', 'society'])
  })
})

describe('category listing', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('asks for the genres and pick tags, paging on the timestamp key', async () => {
    mockFetch.mockResolvedValue({ list: [{ classId: '0xa', name: 'Book' }], nextKey: 1000 })
    const tag = getBookCategoryTag('arts-design')!
    const result = await fetchBookCategoryPage(tag, {
      nextKey: '2000',
      isLibrary: true,
      pageSize: 20,
    })

    expect(mockFetch).toHaveBeenCalledWith('/likernft/book/store/list/genre', {
      query: expect.objectContaining({
        genre: tag.genres,
        pick: undefined,
        key: 2000,
        library: '1',
        limit: 20,
      }),
    })
    expect(result).toMatchObject({ records: [{ classId: '0xa', title: 'Book' }], offset: '1000', hasMore: true })
  })

  describe('genre page picks', () => {
    const history = getBookCategoryTag('history')!

    function mockAPI(tagIds: string[] | Error) {
      mockFetch.mockImplementation(async (path: string) => {
        if (!path.endsWith('/cms/tags')) return { list: [], nextKey: null }
        if (tagIds instanceof Error) throw tagIds
        return { list: tagIds.map(id => ({ id, name: { zh: id, en: id } })) }
      })
    }

    function getSentPickTagIds() {
      const call = mockFetch.mock.calls.find(([path]) => path === '/likernft/book/store/list/genre')
      return call?.[1].query.pick
    }

    it('uses the genre\'s own pick tag when there is one', async () => {
      mockAPI(['picks-history', 'picks-history-biography'])
      await fetchBookCategoryPage(history, {})
      expect(getSentPickTagIds()).toEqual(['picks-history'])
    })

    it('falls back to the category\'s pick tags', async () => {
      mockAPI(['picks-history-biography'])
      await fetchBookCategoryPage(history, {})
      expect(getSentPickTagIds()).toEqual(getBookCategoryPickTagIdsForTag(history))
    })

    it('falls back when the tag list fails to load', async () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
      mockAPI(new Error('down'))
      await fetchBookCategoryPage(history, {})
      expect(getSentPickTagIds()).toEqual(getBookCategoryPickTagIdsForTag(history))
      consoleError.mockRestore()
    })

    it('skips the tag lookup past page 1', async () => {
      mockAPI(['picks-history'])
      await fetchBookCategoryPage(history, { nextKey: '2000' })
      expect(mockFetch).toHaveBeenCalledTimes(1)
      expect(getSentPickTagIds()).toBeUndefined()
    })
  })

  it('lists the Other genre under other, with no pick tags', () => {
    const tag = getBookCategoryTag('other')!
    expect(tag.genres).toEqual(['Other'])
    expect(getBookCategoryPickTagIdsForTag(tag)).toEqual([])
  })

  it('reads genre counts from the API', async () => {
    mockFetch.mockResolvedValue({ counts: { Art: 2, History: 1 } })
    expect(await fetchBookstoreGenreCounts()).toEqual({ Art: 2, History: 1 })
    expect(mockFetch).toHaveBeenCalledWith('/likernft/book/store/list/genre/counts', {
      query: { library: undefined },
    })
  })

  it('counts only library books for the library', async () => {
    mockFetch.mockResolvedValue({ counts: {} })
    await fetchBookstoreGenreCounts({ isLibrary: true })
    expect(mockFetch.mock.calls[0]?.[1]).toEqual({ query: { library: '1' } })
  })
})
