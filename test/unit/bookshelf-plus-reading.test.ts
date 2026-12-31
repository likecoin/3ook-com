import { expect, it, vi } from 'vitest'
import { mockNuxtImport, registerEndpoint } from '@nuxt/test-utils/runtime'
import { ref } from 'vue'
import { useBookshelfStore } from '~/stores/bookshelf'

mockNuxtImport('useUserSession', () => () => ({ loggedIn: ref(true) }))
mockNuxtImport('useLikeNFTClassContract', () => () => ({}))
mockNuxtImport('ensureNFTClassAggregatedMetadataThroughCache', () => vi.fn())
mockNuxtImport('useBookSettingsStore', () => () => ({
  fetchBatchSettings: vi.fn(),
  getSettings: () => undefined,
}))

it('ignores borrowed books of an account the shelf was reset from', async () => {
  const resolvers: ((ids: string[]) => void)[] = []
  registerEndpoint('/api/books/plus-reading', () => new Promise<string[]>(resolve => resolvers.push(resolve)))
  const store = useBookshelfStore()
  store.reset()

  const previousFetch = store.lazyFetchPlusReadingBooks()
  await vi.waitFor(() => expect(resolvers).toHaveLength(1))
  store.reset()
  const currentFetch = store.lazyFetchPlusReadingBooks()
  await vi.waitFor(() => expect(resolvers).toHaveLength(2))
  resolvers[1]!(['0xCurrent'])
  await currentFetch
  resolvers[0]!(['0xprevious'])
  await previousFetch

  expect(store.plusReadingBookIds).toEqual(['0xcurrent'])
})
