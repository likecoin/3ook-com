import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createStickerPack } from '../helpers/create-sticker-pack'
import type { StickerPack } from '~~/shared/types/sticker-pack'
import { stickerPacks } from '~~/shared/constants/sticker-packs'
import AccountPage from '~/pages/account/index.vue'

const { mockState } = vi.hoisted(() => ({ mockState: { isNativeBridge: true } }))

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

function createPack(id: string, overrides: Parameters<typeof createStickerPack>[1] = {}) {
  return createStickerPack({ identifier: id }, overrides)
}

const originalPacks = [...stickerPacks]

// Edits the real list, so the page's own isListed filter is what runs.
function setPacks(packs: StickerPack[]) {
  stickerPacks.splice(0, stickerPacks.length, ...packs)
}

const wrappers: { unmount: () => void }[] = []

async function mountAccountPage() {
  const wrapper = await mountSuspended(AccountPage, {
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
  setPacks([createPack('a')])
  mockState.isNativeBridge = true
})

afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
})

afterAll(() => {
  setPacks(originalPacks)
})

describe('account page item', () => {
  async function hasItem() {
    return (await mountAccountPage()).find('a[href="/stickers"]').exists()
  }

  it('is shown in the app while a pack is listed', async () => {
    expect(await hasItem()).toBe(true)
  })

  it('is hidden with no listed pack', async () => {
    setPacks([createPack('a', { isListed: false })])
    expect(await hasItem()).toBe(false)
  })

  it('is hidden outside the app', async () => {
    mockState.isNativeBridge = false
    expect(await hasItem()).toBe(false)
  })
})
