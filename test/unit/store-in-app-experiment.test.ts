import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref, toValue } from 'vue'
import { useStoreInAppExperiment } from '~/composables/use-store-in-app-experiment'

const { mockState, mockUseABTest, mockFetchVariant } = vi.hoisted(() => ({
  mockState: {
    isApp: { value: false },
    variant: { value: null as string | null },
  },
  mockUseABTest: vi.fn(),
  mockFetchVariant: vi.fn(),
}))

mockNuxtImport('useAppDetection', () => () => ({ isApp: mockState.isApp }))
mockNuxtImport('useABTest', () => mockUseABTest)
mockNuxtImport('fetchFeatureFlagVariant', () => mockFetchVariant)

beforeEach(() => {
  mockState.isApp = ref(false)
  mockState.variant = ref<string | null>(null)
  mockUseABTest.mockReset().mockImplementation(() => ({
    variant: mockState.variant,
    isVariant: (name: string) => mockState.variant.value === name,
  }))
  mockFetchVariant.mockReset()
})

describe('useStoreInAppExperiment', () => {
  it('is visible on the web and never enables the flag read', () => {
    const { isStoreVisibleInApp } = useStoreInAppExperiment()
    expect(isStoreVisibleInApp.value).toBe(true)
    const { enabled } = mockUseABTest.mock.calls[0]![0]
    expect(toValue(enabled)).toBe(false)
  })

  it('is hidden in the app before the variant resolves', () => {
    mockState.isApp.value = true
    expect(useStoreInAppExperiment().isStoreVisibleInApp.value).toBe(false)
  })

  it('is hidden in the app for control', () => {
    mockState.isApp.value = true
    mockState.variant.value = 'control'
    expect(useStoreInAppExperiment().isStoreVisibleInApp.value).toBe(false)
  })

  it('is visible in the app for test', () => {
    mockState.isApp.value = true
    mockState.variant.value = 'test'
    expect(useStoreInAppExperiment().isStoreVisibleInApp.value).toBe(true)
  })

  it('follows a variant that resolves after mount', () => {
    mockState.isApp.value = true
    const { isStoreVisibleInApp } = useStoreInAppExperiment()
    expect(isStoreVisibleInApp.value).toBe(false)
    mockState.variant.value = 'test'
    expect(isStoreVisibleInApp.value).toBe(true)
  })

  it('passes experimentKey "store-in-app" to useABTest', () => {
    useStoreInAppExperiment()
    expect(mockUseABTest.mock.calls[0]![0].experimentKey).toBe('store-in-app')
  })

  it('fetchIsStoreVisibleInApp resolves true on the web without reading the flag', async () => {
    await expect(useStoreInAppExperiment().fetchIsStoreVisibleInApp()).resolves.toBe(true)
    expect(mockFetchVariant).not.toHaveBeenCalled()
  })

  it.each([
    ['test', true],
    ['control', false],
    [null, false],
  ] as const)('fetchIsStoreVisibleInApp resolves %s in the app to %s', async (variant, expected) => {
    mockState.isApp.value = true
    const { fetchIsStoreVisibleInApp } = useStoreInAppExperiment()
    mockFetchVariant.mockResolvedValue(variant)
    await expect(fetchIsStoreVisibleInApp()).resolves.toBe(expected)
    expect(mockFetchVariant).toHaveBeenCalledWith('store-in-app')
  })

  it('fetchIsStoreVisibleInApp agrees with a cached test variant without waiting for this session\'s flags', async () => {
    mockState.isApp.value = true
    mockState.variant.value = 'test'
    const { fetchIsStoreVisibleInApp } = useStoreInAppExperiment()
    // A slow flags request times out to null.
    mockFetchVariant.mockResolvedValue(null)
    await expect(fetchIsStoreVisibleInApp()).resolves.toBe(true)
    expect(mockFetchVariant).not.toHaveBeenCalled()
  })
})
