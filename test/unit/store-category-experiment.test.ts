// @vitest-environment node
import type { H3Event } from 'h3'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const API_KEY = 'phc_test'
const CONFIG = { apiKey: API_KEY, apiHost: 'https://posthog.test' }

const fetchMock = vi.fn()

function createEvent({ cookie, pendingCookie, acceptLanguage = 'zh-HK' }: { cookie?: object, pendingCookie?: string, acceptLanguage?: string } = {}) {
  const headers: Record<string, string> = { 'accept-language': acceptLanguage }
  if (cookie) headers.cookie = `ph_${API_KEY}_posthog=${encodeURIComponent(JSON.stringify(cookie))}`
  if (pendingCookie) headers.cookie = pendingCookie
  const responseHeaders = new Map<string, unknown>()
  const res = {
    getHeader: (name: string) => responseHeaders.get(name),
    setHeader: (name: string, value: unknown) => responseHeaders.set(name, value),
    removeHeader: (name: string) => responseHeaders.delete(name),
  }
  return { node: { req: { headers }, res } } as unknown as H3Event
}

function mockStatus(isEnabled: boolean) {
  fetchMock.mockResolvedValue({ flags: isEnabled ? { 'store-category-experiment': { enabled: true } } : {} })
}

// The experiment status is module state, so each test starts from a cold instance.
async function loadModule() {
  vi.resetModules()
  return import('~~/server/utils/store-category-experiment')
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.stubGlobal('$fetch', fetchMock)
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  fetchMock.mockReset()
})

describe('getStoreCategoryExperimentVariant', () => {
  it('splits devices evenly', async () => {
    const { getStoreCategoryExperimentVariant } = await loadModule()
    const variants = Array.from({ length: 2000 }, (_, index) => getStoreCategoryExperimentVariant(`device-${index}`))
    const testCount = variants.filter(variant => variant === 'test').length
    expect(testCount).toBeGreaterThan(900)
    expect(testCount).toBeLessThan(1100)
  })

  // Answers PostHog itself gave for these device IDs.
  it.each([
    ['device-0', 'control'],
    ['device-1', 'control'],
    ['device-2', 'test'],
    ['device-3', 'control'],
    ['device-4', 'test'],
    ['device-5', 'control'],
  ])('matches PostHog for %s', async (deviceId, variant) => {
    const { getStoreCategoryExperimentVariant } = await loadModule()
    expect(getStoreCategoryExperimentVariant(deviceId)).toBe(variant)
  })
})

describe('assignStoreCategoryExperiment', () => {
  it('gives a first-time visitor a device ID to hand over', async () => {
    mockStatus(true)
    const { assignStoreCategoryExperiment, getStoreCategoryExperimentVariant } = await loadModule()
    const assignment = await assignStoreCategoryExperiment(createEvent(), CONFIG)
    expect(assignment?.isNewDevice).toBe(true)
    expect(assignment?.variant).toBe(getStoreCategoryExperimentVariant(assignment!.deviceId))
  })

  it('keeps a first-time visitor on one variant across a redirect', async () => {
    mockStatus(true)
    const { assignStoreCategoryExperiment } = await loadModule()
    const redirected = createEvent()
    const first = await assignStoreCategoryExperiment(redirected, CONFIG)
    const pendingCookie = String(redirected.node.res.getHeader('set-cookie')).split(';')[0]
    expect(await assignStoreCategoryExperiment(createEvent({ pendingCookie }), CONFIG)).toEqual(first)
  })

  it('buckets a returning visitor by device, so logging in keeps the variant', async () => {
    mockStatus(true)
    const { assignStoreCategoryExperiment } = await loadModule()
    const anonymous = await assignStoreCategoryExperiment(createEvent({ cookie: { distinct_id: 'device-1', $device_id: 'device-1' } }), CONFIG)
    const loggedIn = await assignStoreCategoryExperiment(createEvent({ cookie: { distinct_id: '0xabc', $device_id: 'device-1' } }), CONFIG)
    expect(anonymous).toMatchObject({ deviceId: 'device-1', isNewDevice: false })
    expect(loggedIn).toEqual(anonymous)
  })

  it.each([
    ['a crawler, which sends no Accept-Language', { acceptLanguage: '' }],
    ['an identity without a device ID', { cookie: { distinct_id: '0xabc' } }],
  ])('leaves out %s', async (_label, options) => {
    mockStatus(true)
    const { assignStoreCategoryExperiment } = await loadModule()
    expect(await assignStoreCategoryExperiment(createEvent(options), CONFIG)).toBeUndefined()
  })

  it('assigns nobody while the experiment is off', async () => {
    mockStatus(false)
    const { assignStoreCategoryExperiment } = await loadModule()
    expect(await assignStoreCategoryExperiment(createEvent(), CONFIG)).toBeUndefined()
  })

  it('assigns nobody when PostHog has never answered', async () => {
    fetchMock.mockRejectedValue(new Error('timeout'))
    const { assignStoreCategoryExperiment } = await loadModule()
    expect(await assignStoreCategoryExperiment(createEvent(), CONFIG)).toBeUndefined()
  })

  it('retries soon after a cold start that PostHog did not answer', async () => {
    fetchMock.mockRejectedValueOnce(new Error('timeout'))
    const { assignStoreCategoryExperiment } = await loadModule()
    expect(await assignStoreCategoryExperiment(createEvent(), CONFIG)).toBeUndefined()

    mockStatus(true)
    vi.setSystemTime(Date.now() + 5_000)
    await assignStoreCategoryExperiment(createEvent(), CONFIG)
    await vi.waitFor(async () => {
      expect(await assignStoreCategoryExperiment(createEvent(), CONFIG)).toBeDefined()
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('refreshes the status in the background and keeps it through an outage', async () => {
    mockStatus(true)
    const { assignStoreCategoryExperiment } = await loadModule()
    await assignStoreCategoryExperiment(createEvent(), CONFIG)
    await assignStoreCategoryExperiment(createEvent(), CONFIG)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    fetchMock.mockRejectedValue(new Error('timeout'))
    vi.setSystemTime(Date.now() + 61_000)
    expect(await assignStoreCategoryExperiment(createEvent(), CONFIG)).toBeDefined()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await vi.waitFor(() => expect(console.warn).toHaveBeenCalled())
    expect(await assignStoreCategoryExperiment(createEvent(), CONFIG)).toBeDefined()
  })
})
