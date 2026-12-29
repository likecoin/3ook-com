import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AffiliateBooksModal from '~/components/AffiliateBooksModal.vue'
import PlusVoicesModal from '~/components/PlusVoicesModal.vue'

const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), restrictedIds: [] as string[] }))

mockNuxtImport('apiFetch', () => mocks.apiFetch)
mockNuxtImport('prefetchBookstoreInfo', () => async () => {})
mockNuxtImport('getBookstoreInfoByNFTClassIdFromCache', () => (_: unknown, id: string) => ({
  restrictedTerritories: mocks.restrictedIds.includes(id) ? ['CN'] : undefined,
}))
mockNuxtImport('useDetectedGeolocation', () => () => ({
  detectedCountry: ref('CN'),
  initializeServerGeolocation: vi.fn(),
  initializeClientGeolocation: vi.fn(),
}))
mockNuxtImport('useAffiliatePublishers', () => () => ({ publishers: ref([]), isPending: ref(false) }))

const stubs = {
  UModal: { template: '<div><slot name="body" /></div>' },
  AffiliateBookListItem: { props: ['nftClassId'], template: '<a>{{ nftClassId }}</a>' },
}

async function openModal(component: typeof AffiliateBooksModal | typeof PlusVoicesModal) {
  const wrapper = await mountSuspended(component as typeof AffiliateBooksModal, {
    props: { affiliateLikerId: 'liker', open: false },
    global: { stubs },
  })
  await wrapper.setProps({ open: true })
  await flushPromises()
  return wrapper
}

describe('affiliate book lists in a restricted region', () => {
  beforeEach(() => {
    mocks.restrictedIds = ['0x1']
  })

  it('leaves no cell behind for a restricted book', async () => {
    mocks.apiFetch.mockResolvedValue({ active: true, affiliateClassIds: ['0x1', '0x2'], affiliatePublisherWallets: [] })
    const wrapper = await openModal(AffiliateBooksModal)

    expect(wrapper.findAll('li').map(item => item.text())).toEqual(['0x2'])
  })

  it('shows the empty state when every book is restricted', async () => {
    mocks.apiFetch.mockResolvedValue({ active: true, affiliateClassIds: ['0x1'], affiliatePublisherWallets: [] })
    const wrapper = await openModal(AffiliateBooksModal)

    expect(wrapper.find('section').exists()).toBe(false)
    expect(wrapper.find('p').exists()).toBe(true)
  })

  it('loads the current affiliate when it changes mid-load', async () => {
    const getConfig = (id: string) => ({ active: true, affiliateClassIds: [id], affiliatePublisherWallets: [] })
    let resolveFirst!: (value: unknown) => void
    mocks.apiFetch
      .mockReturnValueOnce(new Promise((resolve) => { resolveFirst = resolve }))
      .mockResolvedValue(getConfig('0x3'))
    const wrapper = await openModal(AffiliateBooksModal)

    await wrapper.setProps({ affiliateLikerId: 'other' })
    resolveFirst(getConfig('0x2'))
    await flushPromises()

    expect(wrapper.findAll('li').map(item => item.text())).toEqual(['0x3'])
  })

  it('backfills the voice preview past a restricted book', async () => {
    mocks.apiFetch.mockResolvedValue({
      sources: [{
        likerId: 'liker',
        customVoices: [{ id: 'voice', name: 'Voice' }],
        affiliateClassIds: ['0x1', '0x2', '0x3', '0x4', '0x5'],
        affiliatePublisherWallets: [],
      }],
    })
    const wrapper = await openModal(PlusVoicesModal)

    expect(wrapper.findAll('li').map(item => item.text())).toEqual(['0x2', '0x3', '0x4', '0x5'])
  })
})
