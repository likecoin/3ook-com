import type { LocationQuery, LocationQueryRaw } from 'vue-router'

// Falls back to the first edition on offer when the requested one is unknown or not on offer.
export function resolvePriceIndex(items: { index: number }[], requestedPriceIndex: number): number {
  const item = items.find(({ index }) => index === requestedPriceIndex) ?? items[0]
  return item?.index ?? 0
}

// The first price index is the default, so it stays out of the URL.
export function getPriceIndexQuery(query: LocationQuery, priceIndex: number): LocationQueryRaw {
  const { price_index: _priceIndex, ...restQuery } = query
  return priceIndex ? { ...restQuery, price_index: String(priceIndex) } : restQuery
}
