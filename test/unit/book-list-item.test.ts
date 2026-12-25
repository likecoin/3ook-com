import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import BookListItem from '~/components/BookListItem.vue'

mockNuxtImport('useAppDetection', () => () => ({ isApp: computed(() => false) }))
// The real one pulls in the bookshelf store, which needs wagmi.
mockNuxtImport('useBookInfo', () => () => ({
  coverSrc: ref(''),
  name: ref('Book'),
  productPageRoute: ref('/store/0x1'),
  isNonNFT: ref(false),
  // Edition 0 is unlisted, so the listed ones no longer sit at their own index.
  pricingItems: ref([
    { index: 1, name: 'Free edition', price: 0, isSoldOut: false },
    { index: 2, name: 'Paid edition', price: 12, isSoldOut: true },
  ]),
}))

describe('BookListItem', () => {
  it('finds its edition by index when an earlier edition is unlisted', async () => {
    const wrapper = await mountSuspended(BookListItem, {
      props: { nftClassId: '0x1', priceIndex: 2 },
      global: { stubs: { BookCover: true, UTooltip: true } },
    })
    expect(wrapper.text()).toContain('Paid edition')
    expect(wrapper.findComponent({ name: 'UCheckbox' }).props('disabled')).toBe(true)
  })
})
