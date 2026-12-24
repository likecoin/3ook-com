import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it } from 'vitest'
import { ref } from 'vue'

import StoreCategoryChips from '~/components/StoreCategoryChips.vue'
import { getBookCategoryGroupBySlug } from '~~/shared/utils/book-category'

const counts = ref<Record<string, number>>()
const error = ref<Error>()

mockNuxtImport('useBookCategoryCounts', () => () => ({ data: counts, error }))

async function mountChips() {
  const wrapper = await mountSuspended(StoreCategoryChips, {
    props: {
      group: getBookCategoryGroupBySlug('religion-philosophy')!,
      shelves: [{ id: 'christianity', label: 'Christianity' }],
      activeTagId: 'religion-philosophy',
      listingRouteName: 'store',
    },
  })
  return () => wrapper.findAll('li a').map(link => link.attributes('href')?.split('/').pop())
}

describe('StoreCategoryChips', () => {
  beforeEach(() => {
    counts.value = undefined
    error.value = undefined
  })

  it('shows the shelves together with the genres, after them', async () => {
    const getChips = await mountChips()
    expect(getChips()).toEqual([])

    counts.value = { Religion: 180, Bibles: 2, Philosophy: 30 }
    await nextTick()
    expect(getChips()).toEqual(['religion-philosophy', 'religion', 'philosophy', 'christianity'])
  })

  it('still shows the shelves when the counts fail to load', async () => {
    const getChips = await mountChips()
    error.value = new Error('down')
    await nextTick()
    expect(getChips()).toEqual(['religion-philosophy', 'christianity'])
  })
})
