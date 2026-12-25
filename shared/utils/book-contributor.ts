export const BOOK_AUTHOR_ROLE = 'author'

export const BOOK_CONTRIBUTOR_ROLES = [
  BOOK_AUTHOR_ROLE,
  'translator',
  'editor',
  'illustrator',
  'photographer',
  'foreword',
  'proofreader',
  'narrator',
  'other',
] as const

export type BookContributorRole = typeof BOOK_CONTRIBUTOR_ROLES[number]

export interface BookContributor {
  name: string
  role: BookContributorRole
  description: string
}

export interface BookContributorGroup {
  role: BookContributorRole
  names: string[]
}

const toText = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

// Everyone credited on a book. Newer books list each person with a role;
// older ones carry a lone `author`, kept whole since a name may hold a comma.
export function getBookContributors(
  metadata?: { author?: BookEntity, contributors?: unknown },
): BookContributor[] {
  const listed = Array.isArray(metadata?.contributors) ? metadata.contributors : []
  const contributors = listed.flatMap((entry): BookContributor[] => {
    const name = toText(entry?.name)
    if (!name) return []
    const role = BOOK_CONTRIBUTOR_ROLES.find(value => value === entry.role) || 'other'
    return [{ name, role, description: toText(entry.description) }]
  })
  if (contributors.length) return contributors
  const author = metadata?.author
  const name = toText(typeof author === 'string' ? author : author?.name)
  if (!name) return []
  const description = toText(typeof author === 'object' ? author?.description : '')
  return [{ name, role: BOOK_AUTHOR_ROLE, description }]
}

// One group per role in the fixed role order, authors first, names deduplicated.
export function groupBookContributorsByRole(contributors: BookContributor[]): BookContributorGroup[] {
  return BOOK_CONTRIBUTOR_ROLES.flatMap((role) => {
    const names = [...new Set(contributors.filter(c => c.role === role).map(c => c.name))]
    return names.length ? [{ role, names }] : []
  })
}
