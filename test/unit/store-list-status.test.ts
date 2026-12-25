import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import StoreListStatus from '~/components/StoreListStatus.vue'

const { mockState } = vi.hoisted(() => ({
  mockState: {
    isStoreVisibleInApp: { value: true },
  },
}))

mockNuxtImport('useStoreInAppExperiment', () => () => ({
  isStoreVisibleInApp: mockState.isStoreVisibleInApp,
  fetchIsStoreVisibleInApp: vi.fn(),
}))

beforeEach(() => {
  mockState.isStoreVisibleInApp = ref(true)
})

function mountLibrarySearchEmpty() {
  return mountSuspended(StoreListStatus, {
    props: { status: 'search-empty', routeName: 'library' },
  })
}

function hasStoreLink(wrapper: Awaited<ReturnType<typeof mountLibrarySearchEmpty>>) {
  return wrapper.findAll('a').some(link => new URL(link.attributes('href')!, 'http://localhost').pathname.endsWith('/store'))
}

describe('StoreListStatus library search-empty hint', () => {
  // useStoreInAppExperiment owns the app check: the web and a test reader both see the store.
  it('links to the Store when the store is visible', async () => {
    const wrapper = await mountLibrarySearchEmpty()
    expect(hasStoreLink(wrapper)).toBe(true)
  })

  it('shows plain text, with no Store link, when the store is hidden', async () => {
    mockState.isStoreVisibleInApp.value = false
    const wrapper = await mountLibrarySearchEmpty()
    expect(hasStoreLink(wrapper)).toBe(false)
  })
})
