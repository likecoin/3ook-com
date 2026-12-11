import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import posthogAttributionPlugin from '~/plugins/posthog-attribution.client'
import { POSTHOG_ATTRIBUTION_KEYS, POSTHOG_LINK_TAG_KEYS } from '~/composables/use-posthog-attribution'

const { mockQuery, mockStoredProperties, mockPostHog } = vi.hoisted(() => {
  const stored: Record<string, unknown> = {}
  return {
    mockQuery: { value: {} as Record<string, string> },
    mockStoredProperties: stored,
    mockPostHog: {
      get_property: vi.fn((key: string) => stored[key]),
      register: vi.fn((props: Record<string, unknown>) => {
        Object.assign(stored, props)
      }),
      register_once: vi.fn((props: Record<string, unknown>) => {
        for (const [key, value] of Object.entries(props)) {
          if (stored[key] === undefined) stored[key] = value
        }
      }),
      unregister: vi.fn((key: string) => {
        Reflect.deleteProperty(stored, key)
      }),
    },
  }
})

mockNuxtImport('useRouteQuery', () => () => (key: string) => mockQuery.value[key] || '')
mockNuxtImport('useScriptPostHog', () => () => ({
  onLoaded: (callback: (ctx: { posthog: typeof mockPostHog }) => void) => callback({ posthog: mockPostHog }),
}))

function setStoredProperties(props: Record<string, unknown>) {
  for (const key of Object.keys(mockStoredProperties)) {
    Reflect.deleteProperty(mockStoredProperties, key)
  }
  Object.assign(mockStoredProperties, props)
}

function runPlugin() {
  return (posthogAttributionPlugin as unknown as () => void)()
}

beforeEach(() => {
  mockQuery.value = {}
  setStoredProperties({})
  vi.clearAllMocks()
})

describe('posthog-attribution.client plugin', () => {
  it('unregisters legacy internal initial_utm_* super properties on an untagged session', () => {
    setStoredProperties({
      initial_utm_source: 'bookstore',
      initial_utm_medium: 'plus-reading-cta',
      initial_utm_campaign: 'legacy',
      initial_utm_content: 'slot',
      initial_utm_term: 'term',
      initial_gclid: 'g1',
      initial_gad_source: '1',
      initial_fbclid: 'fb1',
      initial_ll_source: 'product-page',
    })

    runPlugin()

    for (const key of POSTHOG_LINK_TAG_KEYS) {
      expect(mockPostHog.unregister).toHaveBeenCalledWith(key)
    }
    for (const key of POSTHOG_ATTRIBUTION_KEYS) {
      if (key.startsWith('utm_')) {
        expect(mockPostHog.unregister).toHaveBeenCalledWith(`initial_${key}`)
        expect(mockStoredProperties[`initial_${key}`]).toBeUndefined()
      }
      else {
        expect(mockPostHog.unregister).not.toHaveBeenCalledWith(`initial_${key}`)
      }
    }
    expect(mockStoredProperties.initial_gclid).toBe('g1')
    expect(mockStoredProperties.initial_gad_source).toBe('1')
    expect(mockStoredProperties.initial_fbclid).toBe('fb1')
    expect(mockStoredProperties.initial_ll_source).toBe('product-page')
    expect(mockPostHog.register).not.toHaveBeenCalled()
    expect(mockPostHog.register_once).not.toHaveBeenCalled()
  })

  it.each([
    'product-page',
    'reader',
    'copy-link',
    'Product-Page',
    'bookshelf-item?from=@someone',
    '0x1234567890abcdef1234567890abcdef12345678',
  ])('clears initial_utm_* when stored initial_utm_source is internal (%s)', (source) => {
    setStoredProperties({
      initial_utm_source: source,
      initial_utm_medium: 'plus-reading-cta',
    })

    runPlugin()

    expect(mockStoredProperties.initial_utm_source).toBeUndefined()
    expect(mockStoredProperties.initial_utm_medium).toBeUndefined()
  })

  it('allows real external UTM to seed first-touch after clearing legacy internal initial_utm_*', () => {
    setStoredProperties({
      initial_utm_source: 'bookstore',
      initial_utm_medium: 'plus-reading-cta',
    })
    mockQuery.value = {
      utm_source: 'facebookads',
      utm_medium: 'paid_Instagram_Feed',
      fbclid: 'fb-new',
    }

    runPlugin()

    expect(mockStoredProperties.initial_utm_source).toBe('facebookads')
    expect(mockStoredProperties.initial_utm_medium).toBe('paid_Instagram_Feed')
    expect(mockStoredProperties.initial_fbclid).toBe('fb-new')
  })

  it('preserves genuine external initial_utm_* super properties', () => {
    setStoredProperties({
      initial_utm_source: 'facebookads',
      initial_utm_medium: 'paid_Instagram_Feed',
      initial_utm_campaign: '120210000000000000',
    })

    runPlugin()

    for (const key of POSTHOG_ATTRIBUTION_KEYS) {
      expect(mockPostHog.unregister).not.toHaveBeenCalledWith(`initial_${key}`)
    }
    expect(mockStoredProperties.initial_utm_source).toBe('facebookads')
    expect(mockStoredProperties.initial_utm_medium).toBe('paid_Instagram_Feed')
    expect(mockStoredProperties.initial_utm_campaign).toBe('120210000000000000')
  })

  it('preserves click-id-only initial properties when initial_utm_source is absent', () => {
    setStoredProperties({ initial_gclid: 'gclid-123' })

    runPlugin()

    expect(mockPostHog.unregister).not.toHaveBeenCalledWith('initial_gclid')
    expect(mockStoredProperties.initial_gclid).toBe('gclid-123')
  })

  it('keeps genuine external UTM registration intact on first visit', () => {
    mockQuery.value = {
      utm_source: 'facebookads',
      utm_medium: 'paid_Instagram_Feed',
      utm_campaign: '120210000000000000',
      ll_source: 'product-page',
    }

    runPlugin()

    expect(mockPostHog.register).toHaveBeenCalledWith({
      utm_source: 'facebookads',
      utm_medium: 'paid_Instagram_Feed',
      utm_campaign: '120210000000000000',
    })
    expect(mockPostHog.register_once).toHaveBeenCalledWith({
      initial_utm_source: 'facebookads',
      initial_utm_medium: 'paid_Instagram_Feed',
      initial_utm_campaign: '120210000000000000',
      initial_ll_source: 'product-page',
    })
  })

  it('does not seed initial_utm_* when an internal value arrives as utm_source while preserving click IDs', () => {
    mockQuery.value = {
      utm_source: 'bookstore',
      utm_medium: 'plus-reading-cta',
      gclid: 'g-real',
      gad_source: '1',
      fbclid: 'fb-real',
    }

    runPlugin()

    expect(mockPostHog.register).toHaveBeenCalledWith({
      utm_source: 'bookstore',
      utm_medium: 'plus-reading-cta',
      gclid: 'g-real',
      gad_source: '1',
      fbclid: 'fb-real',
    })
    expect(mockStoredProperties.initial_utm_source).toBeUndefined()
    expect(mockStoredProperties.initial_utm_medium).toBeUndefined()
    expect(mockStoredProperties.initial_gclid).toBe('g-real')
    expect(mockStoredProperties.initial_gad_source).toBe('1')
    expect(mockStoredProperties.initial_fbclid).toBe('fb-real')
  })
})
