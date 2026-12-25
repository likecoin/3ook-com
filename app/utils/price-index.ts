// Falls back to the first edition on offer when the requested one is unknown or not on offer.
export function resolvePriceIndex(items: { index: number }[], requestedPriceIndex: number): number {
  const item = items.find(({ index }) => index === requestedPriceIndex) ?? items[0]
  return item?.index ?? 0
}
