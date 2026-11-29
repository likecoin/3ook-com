import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StickerPack } from '~~/shared/types/sticker-pack'
import StickerPackBanner from '~/components/StickerPackBanner.vue'
import AccountPage from '~/pages/account/index.vue'

const { mockState, mockLogEvent } = vi.hoisted(() => ({
  mockState: { packs: [] as StickerPack[], isNativeBridge: true },
  mockLogEvent: vi.fn(),
}))

vi.mock('~~/shared/constants/sticker-packs', async (importOriginal) => {
  const original = await importOriginal<typeof import('~~/shared/constants/sticker-packs')>()
  return {
    ...original,
    get stickerPacks() { return mockState.packs },
    getListedStickerPacks: () => mockState.packs.filter(p => p.isListed),
  }
})
mockNuxtImport('useLogEvent', () => mockLogEvent)
mockNuxtImport('useAppDetection', () => () => ({
  isApp: computed(() => mockState.isNativeBridge),
  isIOS: computed(() => true),
  isAndroid: computed(() => false),
  isNativeBridge: computed(() => mockState.isNativeBridge),
  appPlatform: computed(() => mockState.isNativeBridge ? 'ios' : 'web'),
}))

// The account page's other cards pull in wallet and payment state this test does not need.
mockNuxtImport('useAccountStore', () => () => ({ isClearingCaches: false }))
mockNuxtImport('useErrorHandler', () => () => ({}))
mockNuxtImport('useStripeConnectManagement', () => () => ({}))
mockNuxtImport('usePlusManagement', () => () => ({ isPaymentPastDue: ref(false) }))
mockNuxtImport('useCustomVoice', () => () => ({ customVoice: ref(null) }))
mockNuxtImport('useNativeIAP', () => () => ({ canStartSubscribeFlow: ref(false) }))
mockNuxtImport('useSubscriptionModal', () => () => ({}))

function createPack(id: string, overrides: Partial<StickerPack> = {}): StickerPack {
  return {
    manifest: {
      identifier: id,
      name: `<b>${id}</b>`,
      publisher: '3ook.com',
      trayImage: 'tray.png',
      animated: false,
      imageDataVersion: '1',
      stickers: [],
    },
    isListed: true,
    ...overrides,
  }
}

const wrappers: { unmount: () => void }[] = []

async function mountEntry(component: typeof StickerPackBanner | typeof AccountPage) {
  const wrapper = await mountSuspended(component, {
    global: {
      stubs: {
        AccountAvatarSection: true,
        AccountIdentityCard: true,
        AccountPlusCard: true,
        AccountSharedMembersCard: true,
        AccountRestorePurchasesCard: true,
        AccountWalletCard: true,
        AccountPreferencesCard: true,
        AccountCreatorCard: true,
      },
    },
  })
  wrappers.push(wrapper)
  await nextTick()
  return wrapper
}

beforeEach(() => {
  localStorage.clear()
  mockLogEvent.mockClear()
  mockState.packs = [createPack('a'), createPack('b')]
  mockState.isNativeBridge = true
})

afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
})

describe('sticker pack banner', () => {
  it('links to the pack and shows its name as text', async () => {
    const wrapper = await mountEntry(StickerPackBanner)
    expect(wrapper.text()).toContain('<b>a</b>')
    expect(wrapper.find('b').exists()).toBe(false)
    const link = wrapper.get('a[href="/stickers/a"]')
    expect(link.text()).toBe(useNuxtApp().$i18n.t('sticker_pack_banner_cta'))

    await link.trigger('click')
    expect(mockLogEvent).toHaveBeenCalledWith('sticker_pack_banner_cta_click', { pack_id: 'a', platform: 'ios' })
  })

  it('gives way to the next pack when dismissed, then to nothing', async () => {
    const wrapper = await mountEntry(StickerPackBanner)
    await wrapper.get('button').trigger('click')
    expect(mockLogEvent).toHaveBeenCalledWith('sticker_pack_banner_dismiss', { pack_id: 'a', platform: 'ios' })
    expect(wrapper.find('a[href="/stickers/a"]').exists()).toBe(false)
    expect(wrapper.find('a[href="/stickers/b"]').exists()).toBe(true)

    await wrapper.get('button').trigger('click')
    expect(wrapper.find('a, button').exists()).toBe(false)
  })

  it.each([
    ['outside the app', () => { mockState.isNativeBridge = false }],
    ['with no listed pack', () => { mockState.packs = [createPack('a', { isListed: false })] }],
  ])('renders nothing %s', async (_, arrange) => {
    arrange()
    const wrapper = await mountEntry(StickerPackBanner)
    expect(wrapper.find('a, button').exists()).toBe(false)
  })
})

describe('account page item', () => {
  async function hasItem() {
    return (await mountEntry(AccountPage)).find('a[href="/stickers"]').exists()
  }

  it('is shown in the app while a pack is listed', async () => {
    expect(await hasItem()).toBe(true)
  })

  it('stays after every pack is dismissed', async () => {
    localStorage.setItem('3ook_sticker_pack_banner_dismissed', '["a","b"]')
    expect(await hasItem()).toBe(true)
  })

  it('is hidden with no listed pack', async () => {
    mockState.packs = [createPack('a', { isListed: false })]
    expect(await hasItem()).toBe(false)
  })

  it('is hidden outside the app', async () => {
    mockState.isNativeBridge = false
    expect(await hasItem()).toBe(false)
  })
})
