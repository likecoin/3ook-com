import { normalizePublishedYear } from '~~/shared/utils/bookstore'

// datePublished is a calendar date parsed as UTC midnight,
// so read it in UTC to avoid showing the previous day west of GMT.
export function getPublishedYearParts(date: Date, locale: string): Intl.DateTimeFormatPart[] {
  return new Intl.DateTimeFormat(locale, { year: 'numeric', timeZone: 'UTC' })
    .formatToParts(date)
    .map(part => part.type === 'literal' ? { ...part, value: part.value.replace(/^年/, ' 年') } : part)
}

export function getPublishedYear(date: Date): string {
  return normalizePublishedYear(date.getUTCFullYear())
}
