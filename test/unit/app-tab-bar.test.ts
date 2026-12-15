import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import AppTabBar from '~/components/AppTabBar.vue'

const { mockState } = vi.hoisted(() => ({
  mockState: {
    isStoreVisibleInApp: { value: true },
    routeName: { value: 'index' },
  },
}))

mockNuxtImport('useStoreInAppExperiment', () => () => ({
  isStoreVisibleInApp: mockState.isStoreVisibleInApp,
  fetchIsStoreVisibleInApp: vi.fn(),
}))
mockNuxtImport('useRouteBaseNameString', () => () => () => mockState.routeName.value)

beforeEach(() => {
  mockState.isStoreVisibleInApp = ref(true)
  mockState.routeName = ref('index')
})

const TAB_KEYS = ['store', 'library', 'shelf', 'account']

type Wrapper = Awaited<ReturnType<typeof mountSuspended>>

function getTabKey(link: ReturnType<Wrapper['find']>) {
  const path = new URL(link.attributes('href')!, 'http://localhost').pathname
  return TAB_KEYS.find(key => path.split('/').includes(key)) ?? path
}

const getTabKeys = (wrapper: Wrapper) => wrapper.findAll('a').map(getTabKey)
const getActiveTabKeys = (wrapper: Wrapper) => wrapper.findAll('a[data-tab-active]').map(getTabKey)

describe('AppTabBar store tab', () => {
  it('shows Store, Li3rary, Shelf, Account in that order when the store is visible', async () => {
    const wrapper = await mountSuspended(AppTabBar)
    expect(getTabKeys(wrapper)).toEqual(['store', 'library', 'shelf', 'account'])
  })

  it('marks Store active, not Li3rary, on a store route when the store is visible', async () => {
    mockState.routeName.value = 'store-nftClassId'
    const wrapper = await mountSuspended(AppTabBar)
    expect(getActiveTabKeys(wrapper)).toEqual(['store'])
  })

  it('drops the Store tab when the store is hidden', async () => {
    mockState.isStoreVisibleInApp.value = false
    const wrapper = await mountSuspended(AppTabBar)
    expect(getTabKeys(wrapper)).toEqual(['library', 'shelf', 'account'])
  })

  it('marks Li3rary active on a store route when the store is hidden', async () => {
    mockState.isStoreVisibleInApp.value = false
    mockState.routeName.value = 'store-nftClassId'
    const wrapper = await mountSuspended(AppTabBar)
    expect(getActiveTabKeys(wrapper)).toEqual(['library'])
  })

  it('adds the Store tab when visibility flips to true after mount', async () => {
    mockState.isStoreVisibleInApp.value = false
    const wrapper = await mountSuspended(AppTabBar)
    expect(getTabKeys(wrapper)).toEqual(['library', 'shelf', 'account'])
    mockState.isStoreVisibleInApp.value = true
    await nextTick()
    expect(getTabKeys(wrapper)).toEqual(['store', 'library', 'shelf', 'account'])
  })
})
