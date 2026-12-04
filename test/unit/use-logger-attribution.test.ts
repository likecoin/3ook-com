import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import type { User } from '#auth-utils'
import { useSetLogSignUp, useSetLogUser } from '~/composables/use-logger'

const { mockIdentify, mockProperties } = vi.hoisted(() => ({
  mockIdentify: vi.fn(),
  mockProperties: { value: {} as Record<string, unknown> },
}))

mockNuxtImport('useScriptGoogleAnalytics', () => () => ({ proxy: { gtag: vi.fn() } }))
mockNuxtImport('useScriptMetaPixel', () => () => ({ proxy: { fbq: vi.fn() } }))
mockNuxtImport('useScriptPostHog', () => () => {
  const posthog = {
    identify: mockIdentify,
    get_property: (key: string) => mockProperties.value[key],
    reset: vi.fn(),
  }
  return {
    proxy: { posthog },
    onLoaded: (callback: (instance: { posthog: typeof posthog }) => void) => callback({ posthog }),
  }
})

function makeUser(evmWallet = '0xabc') {
  return { evmWallet, hasPendingPlusDowngrade: false } as User
}

beforeEach(() => {
  mockIdentify.mockClear()
  mockProperties.value = {}
  localStorage.clear()
})

describe('useSetLogUser PostHog attribution', () => {
  it('omits internal initial_utm_* from $set_once while keeping click IDs, last-touch and link tags', () => {
    mockProperties.value = {
      utm_source: 'bookstore',
      utm_medium: 'plus-reading-cta',
      initial_utm_source: 'bookstore',
      initial_utm_medium: 'plus-reading-cta',
      initial_utm_campaign: 'legacy',
      initial_gclid: 'g-real',
      initial_gad_source: '1',
      initial_fbclid: 'fb-real',
      initial_ll_source: 'product-page',
      initial_ll_medium: 'plus-reading-cta',
    }

    useSetLogSignUp('0xabc')
    useSetLogUser(makeUser('0xabc'), 'en')

    expect(mockIdentify).toHaveBeenCalledTimes(1)
    const setProps = mockIdentify.mock.calls[0]![1] as Record<string, unknown>
    const setOnceProps = mockIdentify.mock.calls[0]![2] as Record<string, unknown>

    expect(setProps.utm_source).toBe('bookstore')
    expect(setProps.utm_medium).toBe('plus-reading-cta')

    expect(setOnceProps.initial_utm_source).toBeUndefined()
    expect(setOnceProps.initial_utm_medium).toBeUndefined()
    expect(setOnceProps.initial_utm_campaign).toBeUndefined()
    expect(setOnceProps.initial_gclid).toBe('g-real')
    expect(setOnceProps.initial_gad_source).toBe('1')
    expect(setOnceProps.initial_fbclid).toBe('fb-real')
    expect(setOnceProps.initial_ll_source).toBe('product-page')
    expect(setOnceProps.initial_ll_medium).toBe('plus-reading-cta')
    expect(setOnceProps.signed_up_at).toMatch(/^\d{4}-\d{2}-\d{2}T/)
  })

  it.each([
    'product-page',
    'reader',
    'copy-link',
    'bookshelf-item?from=@someone',
    '0x1234567890abcdef1234567890abcdef12345678',
  ])('skips internal initial_utm_source (%s) in $set_once', (source) => {
    mockProperties.value = {
      initial_utm_source: source,
      initial_utm_medium: 'plus-reading-cta',
    }

    useSetLogUser(makeUser(), 'en')

    const setOnceProps = mockIdentify.mock.calls[0]![2] as Record<string, unknown>
    expect(setOnceProps).toEqual({})
  })

  it('writes genuine external initial_utm_* into $set_once', () => {
    mockProperties.value = {
      utm_source: 'product-page',
      initial_utm_source: 'facebookads',
      initial_utm_medium: 'paid_Instagram_Feed',
      initial_utm_campaign: '120210000000000000',
      initial_fbclid: 'fb-real',
    }

    useSetLogUser(makeUser(), 'en')

    const setProps = mockIdentify.mock.calls[0]![1] as Record<string, unknown>
    const setOnceProps = mockIdentify.mock.calls[0]![2] as Record<string, unknown>

    expect(setProps.utm_source).toBe('product-page')
    expect(setOnceProps).toEqual({
      initial_utm_source: 'facebookads',
      initial_utm_medium: 'paid_Instagram_Feed',
      initial_utm_campaign: '120210000000000000',
      initial_fbclid: 'fb-real',
    })
  })

  it('keeps click-id-only first-touch attribution when initial_utm_source is absent', () => {
    mockProperties.value = {
      initial_gclid: 'gclid-123',
    }

    useSetLogUser(makeUser(), 'en')

    const setOnceProps = mockIdentify.mock.calls[0]![2] as Record<string, unknown>
    expect(setOnceProps).toEqual({
      initial_gclid: 'gclid-123',
    })
  })
})
