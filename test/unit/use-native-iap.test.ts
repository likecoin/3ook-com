import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { useNativeIAP } from '~/composables/use-native-iap'

// The real one pulls in the account store, which needs a wagmi config.
mockNuxtImport('useDevicePlusEntitlement', () => () => ({ markDevicePlusEntitled: vi.fn() }))

const mountedWrappers: { unmount: () => void }[] = []

async function mountComposable() {
  let result!: ReturnType<typeof useNativeIAP>
  mountedWrappers.push(await mountSuspended(defineComponent({
    setup() {
      result = useNativeIAP()
      return () => h('div')
    },
  })))
  // After mounting: the Nuxt test harness stalls if timers are faked earlier.
  vi.useFakeTimers()
  return result
}

describe('useNativeIAP when posting to native throws', () => {
  beforeEach(() => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('3ook-com-app/1.3.5 (iOS 18.0) Build/1')
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    window.ReactNativeWebView = {
      postMessage: () => {
        throw new TypeError('null is not an object')
      },
    }
    window.__nativeBridge = { features: ['iap'] }
  })

  afterEach(() => {
    mountedWrappers.splice(0).forEach(wrapper => wrapper.unmount())
    vi.restoreAllMocks()
    vi.useRealTimers()
    delete window.ReactNativeWebView
    delete window.__nativeBridge
  })

  it('settles purchase with an error without waiting for the timeout', async () => {
    const { purchase } = await mountComposable()

    await expect(purchase({ period: 'monthly', likerId: 'alice' })).resolves.toEqual({ status: 'error', message: 'Failed to post to native' })
    expect(vi.getTimerCount()).toBe(0)
  })

  it('settles restore with an error without waiting for the timeout', async () => {
    const { restore } = await mountComposable()

    await expect(restore('alice')).resolves.toEqual({ status: 'error', message: 'Failed to post to native' })
    expect(vi.getTimerCount()).toBe(0)
  })

  it('settles manageSubscription with an error without waiting for the timeout', async () => {
    const { manageSubscription } = await mountComposable()

    await expect(manageSubscription()).resolves.toEqual({ status: 'error', message: 'Failed to post to native' })
    expect(vi.getTimerCount()).toBe(0)
  })

  it('resolves no offerings without waiting for the timeout', async () => {
    const { getOfferings } = await mountComposable()

    await expect(getOfferings()).resolves.toEqual([])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('allows a new purchase after a failed handoff', async () => {
    const { purchase } = await mountComposable()
    await purchase({ period: 'monthly', likerId: 'alice' })

    await expect(purchase({ period: 'monthly', likerId: 'alice' })).resolves.toEqual({ status: 'error', message: 'Failed to post to native' })
  })
})
