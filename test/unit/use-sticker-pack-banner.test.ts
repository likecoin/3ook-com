import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { StickerPack } from '~~/shared/types/sticker-pack'
import { getActiveStickerPack, useStickerPackBanner } from '~/composables/use-sticker-pack-banner'

const STORAGE_KEY = '3ook_sticker_pack_banner_dismissed'

const { mockState } = vi.hoisted(() => ({
  mockState: { packs: [] as StickerPack[], isNativeBridge: true },
}))

vi.mock('~~/shared/constants/sticker-packs', async (importOriginal) => {
  const original = await importOriginal<typeof import('~~/shared/constants/sticker-packs')>()
  return {
    ...original,
    get stickerPacks() { return mockState.packs },
  }
})
mockNuxtImport('useAppDetection', () => () => ({
  isNativeBridge: computed(() => mockState.isNativeBridge),
}))

function createPack(id: string, overrides: Partial<StickerPack> = {}): StickerPack {
  return {
    manifest: {
      identifier: id,
      name: id,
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

const NOW = new Date('2026-12-01T00:00:00Z')

describe('getActiveStickerPack', () => {
  function getActiveId(packs: StickerPack[], now = NOW, dismissedIds: string[] = []) {
    return getActiveStickerPack(packs, now, dismissedIds)?.manifest.identifier
  }

  it('takes a listed pack with no dates', () => {
    expect(getActiveId([createPack('a')])).toBe('a')
  })

  it('skips an unlisted pack', () => {
    expect(getActiveId([createPack('a', { isListed: false })])).toBeUndefined()
  })

  it.each([
    ['2026-12-31T15:59:59Z', 'a'],
    ['2026-12-31T16:00:00Z', undefined],
  ])('with endsAt at Hong Kong midnight, %s gives %s', (now, id) => {
    expect(getActiveId([createPack('a', { endsAt: '2027-01-01T00:00:00+08:00' })], new Date(now))).toBe(id)
  })

  it.each([
    ['2026-12-31T15:59:59Z', undefined],
    ['2026-12-31T16:00:00Z', 'a'],
  ])('with startsAt at Hong Kong midnight, %s gives %s', (now, id) => {
    expect(getActiveId([createPack('a', { startsAt: '2027-01-01T00:00:00+08:00' })], new Date(now))).toBe(id)
  })

  it('takes the first active pack in array order', () => {
    expect(getActiveId([
      createPack('ended', { endsAt: '2026-11-01T00:00:00+08:00' }),
      createPack('b'),
      createPack('c'),
    ])).toBe('b')
  })

  it('hides only the dismissed pack', () => {
    const packs = [createPack('a'), createPack('b')]
    expect(getActiveId(packs, NOW, ['a'])).toBe('b')
    expect(getActiveId(packs, NOW, ['a', 'b'])).toBeUndefined()
  })
})

describe('useStickerPackBanner', () => {
  const wrappers: { unmount: () => void }[] = []
  let banner: ReturnType<typeof useStickerPackBanner>

  const Host = defineComponent({
    setup() {
      banner = useStickerPackBanner()
      return () => h('p', banner.pack.value?.manifest.identifier ?? 'none')
    },
  })

  async function mountHost() {
    const wrapper = await mountSuspended(Host)
    wrappers.push(wrapper)
    await nextTick()
    return wrapper
  }

  async function mountAtLastMinute() {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: new Date('2026-12-31T23:59:00+08:00') })
    mockState.packs = [createPack('a', { endsAt: '2027-01-01T00:00:00+08:00' })]
    const wrapper = await mountHost()
    expect(wrapper.text()).toBe('a')
    return wrapper
  }

  function setVisibility(state: DocumentVisibilityState) {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state)
    document.dispatchEvent(new Event('visibilitychange'))
  }

  beforeEach(() => {
    localStorage.clear()
    mockState.packs = [createPack('a'), createPack('b')]
    mockState.isNativeBridge = true
  })

  afterEach(() => {
    wrappers.splice(0).forEach(wrapper => wrapper.unmount())
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('offers the first pack in the app', async () => {
    expect((await mountHost()).text()).toBe('a')
  })

  it('is empty outside the native bridge', async () => {
    mockState.isNativeBridge = false
    expect((await mountHost()).text()).toBe('none')
  })

  it('is empty before mount', async () => {
    const app = createSSRApp(Host)
    expect(await renderToString(app)).toContain('none')
  })

  it('drops a pack that ends while the page stays open', async () => {
    const wrapper = await mountAtLastMinute()
    vi.advanceTimersByTime(2 * 60_000)
    await nextTick()
    expect(wrapper.text()).toBe('none')
  })

  it('drops a pack that ended while the app was in the background', async () => {
    const wrapper = await mountAtLastMinute()
    setVisibility('hidden')
    vi.setSystemTime(new Date('2027-01-02T00:00:00+08:00'))
    setVisibility('visible')
    await nextTick()
    expect(wrapper.text()).toBe('none')
  })

  it('moves to the next pack on dismissal and remembers it per pack', async () => {
    const wrapper = await mountHost()
    banner.dismiss()
    await nextTick()
    expect(wrapper.text()).toBe('b')
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual(['a'])

    expect((await mountHost()).text()).toBe('b')
    mockState.packs = [createPack('a'), createPack('new')]
    expect((await mountHost()).text()).toBe('new')
  })

  it('does nothing when there is no pack to dismiss', async () => {
    mockState.packs = []
    await mountHost()
    banner.dismiss()
    await nextTick()
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')).toEqual([])
  })
})
