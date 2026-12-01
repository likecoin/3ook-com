import { describe, expect, it } from 'vitest'

import { getPublishedDateParts, getPublishedYear } from '~/utils/published-date'

const DATE = new Date('2023-01-01')

describe('getPublishedDateParts', () => {
  it.each([
    ['en', 'January 1, 2023'],
    ['zh-Hant', '2023年1月1日'],
  ])('isolates the year without changing the %s date', (locale, expected) => {
    const parts = getPublishedDateParts(DATE, locale)
    expect(parts.map(part => part.value).join('')).toBe(expected)
    expect(parts.filter(part => part.type === 'year').map(part => part.value)).toEqual(['2023'])
  })
})

describe('getPublishedYear', () => {
  it('reads the year in UTC', () => {
    expect(getPublishedYear(DATE)).toBe('2023')
    expect(getPublishedYear(new Date('2023-12-31T23:59:59Z'))).toBe('2023')
  })

  it.each(['0868-05-11', '+012023-01-01', 'not a date'])('is empty for a year that is not four digits (%s)', (value) => {
    expect(getPublishedYear(new Date(value))).toBe('')
  })
})
