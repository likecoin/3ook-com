import { describe, expect, it } from 'vitest'

import { getPublishedYearLabel, getPublishedYear } from '~/utils/published-date'

const DATE = new Date('2023-01-01')

describe('getPublishedYearLabel', () => {
  it.each([
    ['en', '2023'],
    ['zh-Hant', '2023 年'],
  ])('shows only the year in %s', (locale, expected) => {
    expect(getPublishedYearLabel(DATE, locale)).toBe(expected)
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
