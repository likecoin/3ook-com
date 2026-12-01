import { normalizePublishedYear } from '~~/shared/utils/bookstore'

// datePublished is a calendar date parsed as UTC midnight,
// so read it in UTC to avoid showing the previous day west of GMT.
export function getPublishedDateParts(date: Date, locale: string): Intl.DateTimeFormatPart[] {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).formatToParts(date)
}

export function getPublishedYear(date: Date): string {
  return normalizePublishedYear(date.getUTCFullYear())
}
