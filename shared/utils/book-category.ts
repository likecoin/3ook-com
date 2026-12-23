import {
  BOOK_CATEGORIES,
  BOOK_CATEGORY_GROUPS,
  BOOK_CATEGORY_OTHER_SLUG,
  BOOK_CATEGORY_OTHER_GENRE,
  LEGACY_SHELF_PICK_TAG_IDS,
  RETIRED_SHELF_REDIRECTS,
  type BookCategoryGenre,
  type BookCategoryGroup,
  type BookCategoryGroupSlug,
} from '~~/shared/constants/book-categories'

const GENRE_TO_I18N_MAP = new Map<string, string>(
  BOOK_CATEGORIES.map(category => [category.value, category.i18nKey]),
)

export function getGenreI18nKey(genre: string): string | undefined {
  return GENRE_TO_I18N_MAP.get(genre)
}

export function getBookCategoryGroupI18nKey(slug: BookCategoryGroupSlug): string {
  return `book_category_group.${slug.replaceAll('-', '_')}`
}

export function getBookCategoryGroupBySlug(slug: string): BookCategoryGroup | undefined {
  return BOOK_CATEGORY_GROUPS.find(group => group.slug === slug)
}

export function getBookCategoryGroupByGenre(genre: string): BookCategoryGroup | undefined {
  return BOOK_CATEGORY_GROUPS.find(group => (group.genres as ReadonlyArray<string>).includes(genre))
}

// URL-safe genre slug, e.g. 'Mind, Body, Spirit' → 'mind-body-spirit'.
export function getGenreSlug(genre: string): string {
  return genre.toLowerCase().replaceAll('&', 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

export function getGenreBySlug(group: BookCategoryGroup, slug: string): BookCategoryGenre | undefined {
  return group.genres.find(genre => getGenreSlug(genre) === slug)
}

// Editors rank books inside a category through CMS tags:
// a book on one of its pick tags is listed first, in the tag's order.
function getPickTagId(slug: string): string {
  return `picks-${slug}`
}

export function getBookCategoryPickTagIds(slug: BookCategoryGroupSlug): string[] {
  return [getPickTagId(slug), ...(LEGACY_SHELF_PICK_TAG_IDS[slug] || [])]
}

// Tag ids come from the URL, so `constructor` must not resolve through the prototype.
export function getRetiredShelfRedirect(tagId: string): BookCategoryGroupSlug | undefined {
  return Object.hasOwn(RETIRED_SHELF_REDIRECTS, tagId) ? RETIRED_SHELF_REDIRECTS[tagId] : undefined
}

// Old shelves that neither redirect nor share their category's slug keep their own
// page, reached from the category's chips rather than the pill bar.
export function getBookCategoryShelfTagIds(slug: BookCategoryGroupSlug): string[] {
  return (LEGACY_SHELF_PICK_TAG_IDS[slug] || [])
    .filter(tagId => !getRetiredShelfRedirect(tagId) && tagId !== slug)
}

export function getBookCategoryGroupByShelfTagId(tagId: string): BookCategoryGroup | undefined {
  return BOOK_CATEGORY_GROUPS.find(group => getBookCategoryShelfTagIds(group.slug).includes(tagId))
}

export type BookCategoryTag =
  | { kind: 'group', slug: string, group: BookCategoryGroup, genres: ReadonlyArray<string> }
  | { kind: 'genre', slug: string, group: BookCategoryGroup, genre: BookCategoryGenre, genres: ReadonlyArray<string> }
  | { kind: 'other', slug: string, genres: ReadonlyArray<string> }

// Listing tags that are categories: a group, one of its genres, or `other`.
// A genre named like its group (fiction) resolves to the group.
export function getBookCategoryTag(tagId: string): BookCategoryTag | undefined {
  if (!tagId) return undefined
  if (tagId === BOOK_CATEGORY_OTHER_SLUG) return { kind: 'other', slug: tagId, genres: [BOOK_CATEGORY_OTHER_GENRE] }
  const group = getBookCategoryGroupBySlug(tagId)
  if (group) return { kind: 'group', slug: tagId, group, genres: group.genres }
  for (const genreGroup of BOOK_CATEGORY_GROUPS) {
    const genre = getGenreBySlug(genreGroup, tagId)
    if (genre) return { kind: 'genre', slug: tagId, group: genreGroup, genre, genres: [genre] }
  }
  return undefined
}

// A genre page uses its own `picks-<genre>` tag in place of its category's
// once editors have made one, so `cmsTagIds` lists the tags that exist.
export function getBookCategoryPickTagIdsForTag(
  tag: BookCategoryTag,
  cmsTagIds: ReadonlySet<string> = new Set(),
): string[] {
  if (tag.kind === 'other') return []
  if (tag.kind === 'genre') {
    const genrePickTagId = getPickTagId(tag.slug)
    if (cmsTagIds.has(genrePickTagId)) return [genrePickTagId]
  }
  return getBookCategoryPickTagIds(tag.group.slug)
}
