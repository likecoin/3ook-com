import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  BOOK_CATEGORIES,
  BOOK_CATEGORY_GROUPS,
  getBookCategoryGroupByGenre,
  getBookCategoryGroupBySlug,
  getGenreBySlug,
  getBookCategoryPickTagIds,
  getBookCategoryTag,
  getGenreSlug,
  RETIRED_SHELF_REDIRECTS,
} from '~~/shared/constants/book-categories'
import {
  fetchAirtableCMSGenreCounts,
  fetchAirtableCMSPublicationsByGenres,
  getFormulaForClassIds,
  getFormulaForGenres,
} from '~~/server/utils/airtable'

const { mockFetch } = vi.hoisted(() => ({ mockFetch: vi.fn() }))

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

  it('reads the dedicated pick tag before the legacy shelves', () => {
    expect(getBookCategoryPickTagIds('society-politics'))
      .toEqual(['picks-society-politics', 'social-and-culture', 'humanity-social-science', 'society'])
  })
})

describe('getFormulaForGenres', () => {
  it('keeps the single-genre formula for one genre', () => {
    expect(getFormulaForGenres(['History'])).toBe('{Genre}="History"')
  })

  it('ORs several genres and strips quotes', () => {
    expect(getFormulaForGenres(['Art', 'Mu"sic'])).toBe('OR({Genre}="Art", {Genre}="Music")')
  })

  it('matches books with no genre when given none', () => {
    expect(getFormulaForGenres([])).toBe('NOT({Genre})')
  })
})

describe('getFormulaForClassIds', () => {
  it('matches class ids case-insensitively and drops anything else', () => {
    expect(getFormulaForClassIds(['0xAB', 'x")'])).toBe('LOWER({ID})="0xab"')
    expect(getFormulaForClassIds([])).toBe('FALSE()')
  })
})

describe('Airtable category fetchers', () => {
  beforeEach(() => {
    mockFetch.mockReset()
    vi.spyOn($fetch, 'create').mockReturnValue(mockFetch as unknown as typeof $fetch)
  })

  it('narrows a group listing to the library', async () => {
    mockFetch.mockResolvedValue({ records: [] })
    await fetchAirtableCMSPublicationsByGenres(['Art', 'Music'], { isLibrary: true, pageSize: 20 })

    const [, options] = mockFetch.mock.calls[0]!
    expect(options.body).toMatchObject({
      view: 'search',
      pageSize: 20,
      filterByFormula: 'AND({In Library}, OR({Genre}="Art", {Genre}="Music"))',
    })
  })

  it('counts genres across every page, reading only the Genre field', async () => {
    mockFetch
      .mockResolvedValueOnce({
        records: [{ fields: { Genre: 'Art' } }, { fields: { Genre: 'History' } }],
        offset: 'itr/1',
      })
      .mockResolvedValueOnce({ records: [{ fields: { Genre: 'Art' } }, { fields: {} }] })

    const counts = await fetchAirtableCMSGenreCounts()

    expect(counts).toEqual({ Art: 2, History: 1 })
    expect(mockFetch).toHaveBeenCalledTimes(2)
    expect(mockFetch.mock.calls[0]![1].body).toMatchObject({ fields: ['Genre'], offset: undefined })
    expect(mockFetch.mock.calls[1]![1].body).toMatchObject({ offset: 'itr/1' })
  })
})
