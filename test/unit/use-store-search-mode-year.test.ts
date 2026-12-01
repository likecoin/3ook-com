import { beforeEach, describe, expect, it } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { defineComponent, h, ref } from 'vue'

const mockQuery = ref<Record<string, string>>({})
const mockRouteBaseName = ref('store')

mockNuxtImport('useRouteQuery', () => () => (key: string, defaultValue = '') => mockQuery.value[key] ?? defaultValue)
mockNuxtImport('useRouteBaseNameString', () => () => () => mockRouteBaseName.value)

async function mountSearchMode(query: Record<string, string>) {
  mockQuery.value = query
  let searchMode!: Awaited<ReturnType<typeof useStoreSearchMode>>
  await mountSuspended(defineComponent({
    async setup() {
      searchMode = await useStoreSearchMode()
      return () => h('div')
    },
  }))
  return searchMode
}

describe('useStoreSearchMode publication year', () => {
  beforeEach(() => {
    mockRouteBaseName.value = 'store'
  })

  it('lists the books published in ?year=', async () => {
    const { isSearchMode, searchQuery, searchModeContext } = await mountSearchMode({ year: '2023' })
    expect(isSearchMode.value).toBe(true)
    expect(searchQuery.value).toBe('year:2023')
    expect(searchModeContext.value).toMatchObject({ titlePrefix: '', label: expect.stringContaining('2023') })
  })

  it('describes the library listing apart from the store', async () => {
    const storeDescription = (await mountSearchMode({ year: '2023' })).searchModeContext.value?.description
    mockRouteBaseName.value = 'library'
    const libraryDescription = (await mountSearchMode({ year: '2023' })).searchModeContext.value?.description
    expect(libraryDescription).toContain('2023')
    expect(libraryDescription).not.toBe(storeDescription)
  })

  it.each(['abcd', '23', '0050', '20233', ''])('ignores an invalid year (%j)', async (year) => {
    const { isSearchMode, queryYear, searchModeContext } = await mountSearchMode({ year })
    expect(queryYear.value).toBe('')
    expect(isSearchMode.value).toBe(false)
    expect(searchModeContext.value).toBeNull()
  })

  it('yields to a narrower filter', async () => {
    const { searchQuery } = await mountSearchMode({ q: 'book', year: '2023' })
    expect(searchQuery.value).toBe('q:book')
  })
})
