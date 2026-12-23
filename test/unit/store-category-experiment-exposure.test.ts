import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { posthog } = vi.hoisted(() => ({
  posthog: {
    variant: undefined as string | undefined,
    getFeatureFlag: vi.fn(),
    onFeatureFlags: vi.fn(),
  },
}))

mockNuxtImport('useScriptPostHog', () => () => ({
  onLoaded: (callback: (instance: { posthog: typeof posthog }) => void) => callback({ posthog }),
}))

async function mountWithVariant(variant: 'control' | 'test' | null, { enabled = true } = {}) {
  await mountSuspended(defineComponent({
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
  beforeEach(() => {
    document.cookie = 'store_categories=; max-age=0'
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

  it('skips visitors outside the experiment and staff previews', async () => {
    posthog.variant = 'test'
    await mountWithVariant(null)
    document.cookie = 'store_categories=true'
    await mountWithVariant('test')
    expect(posthog.getFeatureFlag).not.toHaveBeenCalled()
  })
})
