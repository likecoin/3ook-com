import { describe, expect, it } from 'vitest'
import { getPriceIndexQuery, resolvePriceIndex } from '~/utils/price-index'

describe('resolvePriceIndex', () => {
  const items = [{ index: 3 }, { index: 1 }]

  it('matches the item index, not the array position', () => {
    expect(resolvePriceIndex(items, 1)).toBe(1)
    expect(resolvePriceIndex(items, 3)).toBe(3)
  })

  it('falls back to the first edition for an unlisted, out-of-range or malformed index', () => {
    expect(resolvePriceIndex(items, 0)).toBe(3)
    expect(resolvePriceIndex(items, 99)).toBe(3)
    expect(resolvePriceIndex(items, Number.NaN)).toBe(3)
  })

  it('returns 0 when there is no edition', () => {
    expect(resolvePriceIndex([], 2)).toBe(0)
  })
})

describe('getPriceIndexQuery', () => {
  const query = { from: '@ckxpress', utm_source: 'newsletter' }

  it('sets the price index and keeps the other params', () => {
    expect(getPriceIndexQuery(query, 2)).toEqual({ ...query, price_index: '2' })
    expect(getPriceIndexQuery({ ...query, price_index: '1' }, 2)).toEqual({ ...query, price_index: '2' })
  })

  it('removes the param for price index 0', () => {
    expect(getPriceIndexQuery({ ...query, price_index: '2' }, 0)).toEqual(query)
  })
})
