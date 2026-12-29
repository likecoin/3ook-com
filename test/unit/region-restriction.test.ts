import { describe, expect, it } from 'vitest'
import { getIsBookRegionConcealed, getIsBookRegionRestricted } from '~~/shared/utils/bookstore'

describe('getIsBookRegionRestricted', () => {
  it('restricts only when the region is on the list', () => {
    expect(getIsBookRegionRestricted(['HK'], 'HK')).toBe(true)
    expect(getIsBookRegionRestricted(['HK'], 'TW')).toBe(false)
    expect(getIsBookRegionRestricted(['HK', 'MO'], 'MO')).toBe(true)
  })

  it('never restricts without a resolved region', () => {
    expect(getIsBookRegionRestricted(['HK'], undefined)).toBe(false)
    expect(getIsBookRegionRestricted(['HK'], '')).toBe(false)
  })

  it('restricts regardless of the territory casing upstream sends', () => {
    expect(getIsBookRegionRestricted(['hk'], 'HK')).toBe(true)
    expect(getIsBookRegionRestricted(['Hk'], 'HK')).toBe(true)
  })

  it('never restricts an untagged book', () => {
    expect(getIsBookRegionRestricted(undefined, 'HK')).toBe(false)
    expect(getIsBookRegionRestricted([], 'HK')).toBe(false)
  })
})

describe('getIsBookRegionConcealed', () => {
  it('conceals a CN-restricted book from CN readers', () => {
    expect(getIsBookRegionConcealed(['CN'], 'CN')).toBe(true)
    expect(getIsBookRegionConcealed(['HK', 'cn'], 'CN')).toBe(true)
  })

  it('leaves other restricted regions on the restriction notice', () => {
    expect(getIsBookRegionConcealed(['HK'], 'HK')).toBe(false)
    expect(getIsBookRegionConcealed(['HK', 'CN'], 'HK')).toBe(false)
  })

  it('never conceals a book CN readers may see', () => {
    expect(getIsBookRegionConcealed(['HK'], 'CN')).toBe(false)
    expect(getIsBookRegionConcealed([], 'CN')).toBe(false)
    expect(getIsBookRegionConcealed(undefined, 'CN')).toBe(false)
  })

  it('never conceals without a resolved region', () => {
    expect(getIsBookRegionConcealed(['CN'], undefined)).toBe(false)
  })
})
