// Store-facing index of the edition Save to list adds: the first paid one.
export function getSavePriceIndex(pricingItems: { index: number, price: number }[]): number | undefined {
  return pricingItems.find(item => item.price > 0)?.index
}
