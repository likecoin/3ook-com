import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchFeatureFlagVariant } from '~/composables/use-feature-flag-enabled'

const { mockPostHog, mockState } = vi.hoisted(() => ({
  mockPostHog: {
    getFeatureFlag: vi.fn(),
    onFeatureFlags: vi.fn(),
  },
  mockState: { isLoaded: true },
}))

mockNuxtImport('useScriptPostHog', () => () => ({
  onLoaded: (cb: (ctx: { posthog: typeof mockPostHog }) => void) => {
    if (mockState.isLoaded) cb({ posthog: mockPostHog })
  },
}))

const mockUnsubscribe = vi.fn()

beforeEach(() => {
  vi.useFakeTimers()
  mockState.isLoaded = true
  mockUnsubscribe.mockReset()
  mockPostHog.getFeatureFlag.mockReset()
  // Like posthog-js, fires synchronously when flags are already loaded.
  mockPostHog.onFeatureFlags.mockReset().mockImplementation((cb: () => void) => {
    cb()
    return mockUnsubscribe
  })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('fetchFeatureFlagVariant', () => {
  it('resolves the variant name once flags load', async () => {
    mockPostHog.getFeatureFlag.mockReturnValue('control')
    await expect(fetchFeatureFlagVariant('store-in-app')).resolves.toBe('control')
    expect(mockPostHog.getFeatureFlag).toHaveBeenCalledWith('store-in-app')
  })

  it('resolves "test" for the test variant', async () => {
    mockPostHog.getFeatureFlag.mockReturnValue('test')
    await expect(fetchFeatureFlagVariant('store-in-app')).resolves.toBe('test')
  })

  it.each([true, false, undefined])('resolves null when the flag is %s', async (value) => {
    mockPostHog.getFeatureFlag.mockReturnValue(value)
    await expect(fetchFeatureFlagVariant('store-in-app')).resolves.toBeNull()
  })

  it('resolves null after 3000 ms when PostHog never loads', async () => {
    mockState.isLoaded = false
    const promise = fetchFeatureFlagVariant('store-in-app')
    vi.advanceTimersByTime(3000)
    await expect(promise).resolves.toBeNull()
  })

  it('unsubscribes its onFeatureFlags listener once settled', async () => {
    mockPostHog.getFeatureFlag.mockReturnValue('test')
    await fetchFeatureFlagVariant('store-in-app')
    expect(mockUnsubscribe).toHaveBeenCalledTimes(1)
  })

  it('unsubscribes its listener when it times out after subscribing', async () => {
    // Loaded, but flags never arrive.
    mockPostHog.onFeatureFlags.mockReset().mockReturnValue(mockUnsubscribe)
    const promise = fetchFeatureFlagVariant('store-in-app')
    expect(mockUnsubscribe).not.toHaveBeenCalled()
    vi.advanceTimersByTime(3000)
    await expect(promise).resolves.toBeNull()
    expect(mockUnsubscribe).toHaveBeenCalledTimes(1)
  })
})
