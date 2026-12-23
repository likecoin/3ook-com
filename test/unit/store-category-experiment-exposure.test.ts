import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { posthog, previewCookie } = vi.hoisted(() => ({
  posthog: {
    variant: undefined as string | undefined,
    getFeatureFlag: vi.fn(),
    onFeatureFlags: vi.fn(),
  },
  previewCookie: { value: null as boolean | null },
}))

mockNuxtImport('useScriptPostHog', () => () => ({
  onLoaded: (callback: (instance: { posthog: typeof posthog }) => void) => callback({ posthog }),
}))
mockNuxtImport('useCookie', original => (name: string, ...args: unknown[]) =>
  name === 'store_categories' ? previewCookie : original(name, ...args))

let wrapper: Awaited<ReturnType<typeof mountSuspended>> | undefined

async function mountWithVariant(variant: 'control' | 'test' | null, { enabled = true } = {}) {
  wrapper = await mountSuspended(defineComponent({
    setup() {
      useStoreCategoryExperimentAssignment().value = variant && { variant, deviceId: 'device-1', isNewDevice: false }
      useStoreCategoryExperimentExposure({ enabled })
      return () => h('div')
    },
  }))
}

// A plain read is what makes posthog-js send `$feature_flag_called`, once per variant.
function getHasExposure() {
  return posthog.getFeatureFlag.mock.calls.some(([, options]) => options?.send_event !== false)
}

describe('useStoreCategoryExperimentExposure', () => {
  // A component left mounted would keep reading flags during later tests.
  afterEach(() => wrapper?.unmount())

  beforeEach(() => {
    previewCookie.value = null
    clearNuxtState(undefined, { reset: false })
    posthog.getFeatureFlag.mockReset().mockImplementation(() => posthog.variant)
    posthog.onFeatureFlags.mockReset().mockImplementation((callback: () => void) => {
      callback()
      return () => {}
    })
  })

  it.each(['control', 'test'] as const)('records the %s group', async (variant) => {
    posthog.variant = variant
    await mountWithVariant(variant)
    expect(getHasExposure()).toBe(true)
  })

  it('skips a visitor PostHog puts in the other group', async () => {
    posthog.variant = 'control'
    await mountWithVariant('test')
    expect(getHasExposure()).toBe(false)
  })

  it('skips pages without the store header', async () => {
    posthog.variant = 'test'
    await mountWithVariant('test', { enabled: false })
    expect(posthog.getFeatureFlag).not.toHaveBeenCalled()
  })

  it('still skips a preview whose cookie is cleared while it is on screen', async () => {
    posthog.variant = 'control'
    previewCookie.value = true
    expect(useIsStoreCategoryEnabled().value).toBe(true)
    previewCookie.value = null
    await mountWithVariant('control')
    expect(posthog.getFeatureFlag).not.toHaveBeenCalled()
  })

  it('skips visitors outside the experiment', async () => {
    posthog.variant = 'test'
    await mountWithVariant(null)
    expect(posthog.getFeatureFlag).not.toHaveBeenCalled()
  })

  it('skips staff previews', async () => {
    posthog.variant = 'test'
    previewCookie.value = true
    await mountWithVariant('test')
    expect(posthog.getFeatureFlag).not.toHaveBeenCalled()
  })
})
