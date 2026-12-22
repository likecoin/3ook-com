export const BOOK_CATEGORIES = [
  { i18nKey: 'book_category.antiques_collectibles', value: 'Antiques & Collectibles' },
  { i18nKey: 'book_category.architecture', value: 'Architecture' },
  { i18nKey: 'book_category.art', value: 'Art' },
  { i18nKey: 'book_category.bibles', value: 'Bibles' },
  { i18nKey: 'book_category.biography_autobiography', value: 'Biography & Autobiography' },
  { i18nKey: 'book_category.business_economics', value: 'Business & Economics' },
  { i18nKey: 'book_category.comics_graphic_novels', value: 'Comics & Graphic Novels' },
  { i18nKey: 'book_category.computers', value: 'Computers' },
  { i18nKey: 'book_category.cooking', value: 'Cooking' },
  { i18nKey: 'book_category.crafts_hobbies', value: 'Crafts & Hobbies' },
  { i18nKey: 'book_category.design', value: 'Design' },
  { i18nKey: 'book_category.drama', value: 'Drama' },
  { i18nKey: 'book_category.education', value: 'Education' },
  { i18nKey: 'book_category.family_relationships', value: 'Family & Relationships' },
  { i18nKey: 'book_category.fiction', value: 'Fiction' },
  { i18nKey: 'book_category.games_activities', value: 'Games & Activities' },
  { i18nKey: 'book_category.gardening', value: 'Gardening' },
  { i18nKey: 'book_category.health_fitness', value: 'Health & Fitness' },
  { i18nKey: 'book_category.history', value: 'History' },
  { i18nKey: 'book_category.house_home', value: 'House & Home' },
  { i18nKey: 'book_category.humor', value: 'Humor' },
  { i18nKey: 'book_category.juvenile_fiction', value: 'Juvenile Fiction' },
  { i18nKey: 'book_category.juvenile_nonfiction', value: 'Juvenile Nonfiction' },
  { i18nKey: 'book_category.language_arts_disciplines', value: 'Language Arts & Disciplines' },
  { i18nKey: 'book_category.language_study', value: 'Language Study' },
  { i18nKey: 'book_category.law', value: 'Law' },
  { i18nKey: 'book_category.literary_collections', value: 'Literary Collections' },
  { i18nKey: 'book_category.literary_criticism', value: 'Literary Criticism' },
  { i18nKey: 'book_category.mathematics', value: 'Mathematics' },
  { i18nKey: 'book_category.medical', value: 'Medical' },
  { i18nKey: 'book_category.mind_body_spirit', value: 'Mind, Body, Spirit' },
  { i18nKey: 'book_category.music', value: 'Music' },
  { i18nKey: 'book_category.nature', value: 'Nature' },
  { i18nKey: 'book_category.performing_arts', value: 'Performing Arts' },
  { i18nKey: 'book_category.pets', value: 'Pets' },
  { i18nKey: 'book_category.philosophy', value: 'Philosophy' },
  { i18nKey: 'book_category.photography', value: 'Photography' },
  { i18nKey: 'book_category.poetry', value: 'Poetry' },
  { i18nKey: 'book_category.political_science', value: 'Political Science' },
  { i18nKey: 'book_category.psychology', value: 'Psychology' },
  { i18nKey: 'book_category.reference', value: 'Reference' },
  { i18nKey: 'book_category.religion', value: 'Religion' },
  { i18nKey: 'book_category.science', value: 'Science' },
  { i18nKey: 'book_category.self_help', value: 'Self-Help' },
  { i18nKey: 'book_category.social_science', value: 'Social Science' },
  { i18nKey: 'book_category.sports_recreation', value: 'Sports & Recreation' },
  { i18nKey: 'book_category.study_aids', value: 'Study Aids' },
  { i18nKey: 'book_category.technology_engineering', value: 'Technology & Engineering' },
  { i18nKey: 'book_category.transportation', value: 'Transportation' },
  { i18nKey: 'book_category.travel', value: 'Travel' },
  { i18nKey: 'book_category.true_crime', value: 'True Crime' },
  { i18nKey: 'book_category.young_adult_fiction', value: 'Young Adult Fiction' },
  { i18nKey: 'book_category.young_adult_nonfiction', value: 'Young Adult Nonfiction' },
] as const

const GENRE_TO_I18N_MAP = new Map<string, string>(
  BOOK_CATEGORIES.map(category => [category.value, category.i18nKey]),
)

export function getGenreI18nKey(genre: string): string | undefined {
  return GENRE_TO_I18N_MAP.get(genre)
}

export type BookCategoryGenre = typeof BOOK_CATEGORIES[number]['value']

// Browse folds the 54 genres into a few groups, so each has enough books to browse.
// Listed by size, which is the order the directory and the homepage strip show them in.
export const BOOK_CATEGORY_GROUPS = [
  { slug: 'fiction', genres: ['Fiction', 'Comics & Graphic Novels', 'Humor'] },
  { slug: 'society-politics', genres: ['Social Science', 'Political Science', 'Law', 'True Crime'] },
  { slug: 'history-biography', genres: ['History', 'Biography & Autobiography'] },
  { slug: 'mind-growth', genres: ['Self-Help', 'Psychology', 'Family & Relationships', 'Mind, Body, Spirit'] },
  { slug: 'religion-philosophy', genres: ['Religion', 'Bibles', 'Philosophy'] },
  { slug: 'literature', genres: ['Literary Collections', 'Literary Criticism', 'Poetry', 'Drama'] },
  { slug: 'business', genres: ['Business & Economics'] },
  {
    slug: 'lifestyle-travel',
    genres: [
      'Travel',
      'Sports & Recreation',
      'Health & Fitness',
      'Cooking',
      'House & Home',
      'Gardening',
      'Pets',
      'Transportation',
      'Crafts & Hobbies',
      'Games & Activities',
    ],
  },
  { slug: 'children-teens', genres: ['Juvenile Fiction', 'Juvenile Nonfiction', 'Young Adult Fiction', 'Young Adult Nonfiction'] },
  { slug: 'language-education', genres: ['Language Study', 'Language Arts & Disciplines', 'Education', 'Study Aids', 'Reference'] },
  {
    slug: 'science-technology',
    genres: ['Science', 'Technology & Engineering', 'Medical', 'Nature', 'Computers', 'Mathematics'],
  },
  {
    slug: 'arts-design',
    genres: ['Art', 'Music', 'Architecture', 'Photography', 'Design', 'Performing Arts', 'Antiques & Collectibles'],
  },
] as const satisfies ReadonlyArray<{ slug: string, genres: ReadonlyArray<BookCategoryGenre> }>

export type BookCategoryGroup = typeof BOOK_CATEGORY_GROUPS[number]
export type BookCategoryGroupSlug = BookCategoryGroup['slug']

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

// The publish form's catch-all genre gets its own tab. Books with no genre
// at all can't be listed: Firestore can't query a missing field.
export const BOOK_CATEGORY_OTHER_SLUG = 'other'
export const BOOK_CATEGORY_OTHER_GENRE = 'Other'

// Editors rank books inside a category through CMS tags: a book on one of the
// category's pick tags is listed first, in the tag's order. `picks-<group>` is
// the dedicated tag; the retired shelves keep their curation working meanwhile.
const LEGACY_SHELF_PICK_TAG_IDS: Partial<Record<BookCategoryGroupSlug, string[]>> = {
  'fiction': ['popular-literature'],
  'society-politics': ['social-and-culture', 'humanity-social-science', 'society'],
  'mind-growth': ['personal-growth'],
  'religion-philosophy': ['christianity'],
  'literature': ['literature'],
  'business': ['business'],
  'lifestyle-travel': ['life-style'],
  'children-teens': ['children-books'],
  'science-technology': ['general-knowledge'],
}

function getPickTagId(slug: string): string {
  return `picks-${slug}`
}

export function getBookCategoryPickTagIds(slug: BookCategoryGroupSlug): string[] {
  return [getPickTagId(slug), ...(LEGACY_SHELF_PICK_TAG_IDS[slug] || [])]
}

// Curated shelves the categories replace, each sent to its closest category.
// Shelves that share a category slug (literature, business) need no redirect.
export const RETIRED_SHELF_REDIRECTS: Record<string, BookCategoryGroupSlug> = {
  'popular-literature': 'fiction',
  'social-and-culture': 'society-politics',
  'humanity-social-science': 'society-politics',
  'society': 'society-politics',
  'personal-growth': 'mind-growth',
  'life-style': 'lifestyle-travel',
  'children-books': 'children-teens',
  'general-knowledge': 'science-technology',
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

// A CMS tag editors place in the tag list to mark where the category pills go;
// it never shows as a pill itself and has no page of its own.
export const BOOK_CATEGORY_PILLS_PLACEHOLDER_TAG_ID = 'categories'

// CMS tags the pill bar hides, since a category pill or chip now leads to them.
export const PILL_BAR_HIDDEN_TAG_IDS: ReadonlySet<string> = new Set([
  ...Object.values(LEGACY_SHELF_PICK_TAG_IDS).flat(),
  ...BOOK_CATEGORY_GROUPS.map(group => group.slug),
])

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
