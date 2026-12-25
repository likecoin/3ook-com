import { normalizePublishedYear } from '~~/shared/utils/bookstore'

// datePublished is a calendar date parsed as UTC midnight,
// so read it in UTC to avoid showing the previous day west of GMT.
export function getPublishedYearLabel(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, { year: 'numeric', timeZone: 'UTC' })
    .format(date)
    .replace(/年$/, ' 年')
}

export function getPublishedYear(date: Date): string {
  return normalizePublishedYear(date.getUTCFullYear())
}
