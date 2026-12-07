import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useStickerPackDownloadLink } from '~/composables/use-sticker-pack-download-link'

const { mockLogEvent, mockNavigateTo, mockQuery, mockToast } = vi.hoisted(() => ({
  mockLogEvent: vi.fn(),
  mockNavigateTo: vi.fn(),
  mockQuery: { value: {} as Record<string, string> },
  mockToast: { add: vi.fn(), remove: vi.fn() },
}))
mockNuxtImport('useLogEvent', () => mockLogEvent)
mockNuxtImport('navigateTo', () => mockNavigateTo)
mockNuxtImport('useToast', () => () => mockToast)
mockNuxtImport('useRouteQuery', () => () => (key: string) => mockQuery.value[key] || '')

const UA = {
  ios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36',
  desktop: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/130 Safari/537.36',
}
const APP_UA = `${UA.ios} 3ook-com-app/1.3.5 (iOS 18.0) Build/1`

const postMessage = vi.fn()

const Host = defineComponent({
  setup() {
    useStickerPackDownloadLink()
    return () => h('div')
  },
})

function t(key: string) {
  return useNuxtApp().$i18n.t(key)
}

function setUserAgent(userAgent: string) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent)
  Object.defineProperty(navigator, 'maxTouchPoints', { value: 0, configurable: true })
}

function setNative(features: string[]) {
  setUserAgent(APP_UA)
  window.ReactNativeWebView = { postMessage }
  window.__nativeBridge = { features }
}

async function mountHost(packId = 'q-agent') {
  mockQuery.value = { sticker_whatsapp: packId }
  const wrapper = await mountSuspended(Host)
  await flushPromises()
  return wrapper
}

function getSent() {
  return postMessage.mock.calls
    .map(([message]) => JSON.parse(message as string))
    .filter(message => message.type === 'addWhatsAppStickerPack')
}

function getLoggedEvents(name: string) {
  return mockLogEvent.mock.calls.filter(([eventName]) => eventName === name).map(([, params]) => params)
}

beforeEach(() => {
  postMessage.mockClear()
  mockLogEvent.mockClear()
  mockNavigateTo.mockReset()
  mockToast.add.mockClear()
  mockQuery.value = {}
})

afterEach(() => {
  vi.restoreAllMocks()
  delete window.ReactNativeWebView
  delete window.__nativeBridge
})

describe('useStickerPackDownloadLink', () => {
  it('does nothing without the query', async () => {
    setUserAgent(UA.ios)
    mockQuery.value = {}
    await mountSuspended(Host)
    await flushPromises()

    expect(mockNavigateTo).not.toHaveBeenCalled()
    expect(mockLogEvent).not.toHaveBeenCalled()
  })

  it('drops the query and ignores an unknown pack', async () => {
    setNative(['whatsappStickers'])
    await mountHost('missing')

    expect(mockNavigateTo).toHaveBeenCalledExactlyOnceWith({ query: {} }, { replace: true })
    expect(getSent()).toHaveLength(0)
    expect(mockLogEvent).not.toHaveBeenCalled()
  })

  it('adds the pack in the app without a sticker page', async () => {
    setNative(['whatsappStickers'])
    await mountHost()

    expect(mockNavigateTo).toHaveBeenCalledExactlyOnceWith({ query: {} }, { replace: true })
    expect(getSent()).toHaveLength(1)
    expect(getSent()[0].manifestUrl).toMatch(/\/sticker-packs\/q-agent\/manifest\.json$/)

    window.dispatchEvent(new CustomEvent('nativeBridgeEvent', {
      detail: { type: 'whatsappStickerPackResult', requestId: getSent()[0].requestId, status: 'added' },
    }))
    await flushPromises()

    expect(mockToast.add).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      title: t('sticker_pack_status_added'),
      color: 'success',
    }))
    expect(getLoggedEvents('sticker_pack_download_link')).toEqual([
      { pack_id: 'q-agent', platform: 'ios', mode: 'native' },
    ])
    expect(getLoggedEvents('sticker_pack_result')).toEqual([
      { pack_id: 'q-agent', platform: 'ios', status: 'added', code: undefined },
    ])
  })

  it('stays quiet when the page is left before the app answers', async () => {
    setNative(['whatsappStickers'])
    const wrapper = await mountHost()
    wrapper.unmount()
    await flushPromises()

    expect(mockToast.add).not.toHaveBeenCalled()
    expect(getLoggedEvents('sticker_pack_result')).toEqual([])
  })

  it('does not open WhatsApp when the page is left while the link is cleared', async () => {
    setNative(['whatsappStickers'])
    let finishNavigation = () => {}
    mockNavigateTo.mockReturnValueOnce(new Promise<void>((resolve) => {
      finishNavigation = resolve
    }))
    mockQuery.value = { sticker_whatsapp: 'q-agent' }
    const wrapper = await mountSuspended(Host)
    await flushPromises()
    wrapper.unmount()
    finishNavigation()
    await flushPromises()

    expect(getSent()).toHaveLength(0)
    expect(mockLogEvent).not.toHaveBeenCalled()
  })

  it('sends readers back to the sticker link when WhatsApp is missing', async () => {
    setNative(['whatsappStickers'])
    await mountHost()
    window.dispatchEvent(new CustomEvent('nativeBridgeEvent', {
      detail: {
        type: 'whatsappStickerPackResult',
        requestId: getSent()[0].requestId,
        status: 'error',
        code: 'whatsapp_not_installed',
      },
    }))
    await flushPromises()

    expect(mockToast.add).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      title: t('sticker_pack_download_link_error_whatsapp_not_installed'),
      color: 'error',
    }))
  })

  it('stays quiet when another sticker pack request is already running', async () => {
    setNative(['whatsappStickers'])
    await mountHost()
    window.dispatchEvent(new CustomEvent('nativeBridgeEvent', {
      detail: {
        type: 'whatsappStickerPackResult',
        requestId: getSent()[0].requestId,
        status: 'error',
        code: 'busy',
      },
    }))
    await flushPromises()

    expect(mockToast.add).not.toHaveBeenCalled()
    expect(getLoggedEvents('sticker_pack_result')).toEqual([
      { pack_id: 'q-agent', platform: 'ios', status: 'error', code: 'busy' },
    ])
  })

  it('asks an older app to update', async () => {
    setNative([])
    await mountHost()

    expect(getSent()).toHaveLength(0)
    const [options] = mockToast.add.mock.lastCall!
    expect(options.title).toBe(t('sticker_pack_update_app_hint'))
    expect(options.actions[0].to).toContain('https://apps.apple.com/app/id6757783481?')
  })

  it.each([
    ['ios', UA.ios, 'app_store', 'https://apps.apple.com/app/id6757783481?'],
    ['android', UA.android, 'google_play', 'https://play.google.com/store/apps/details?id=land.liker.book3app&'],
  ])('sends a %s browser to the store', async (_, userAgent, store, storeURL) => {
    setUserAgent(userAgent)
    await mountHost()

    expect(mockNavigateTo).toHaveBeenCalledTimes(2)
    const [url, options] = mockNavigateTo.mock.lastCall!
    expect(url).toContain(storeURL)
    expect(options).toEqual({ external: true })
    expect(getLoggedEvents('app_download_click')).toEqual([
      expect.objectContaining({ store, placement: 'sticker_pack' }),
    ])
  })

  it('tells desktop readers to use their phone and keeps the link whole', async () => {
    setUserAgent(UA.desktop)
    await mountHost()

    expect(mockNavigateTo).not.toHaveBeenCalled()
    expect(mockToast.add).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      title: t('sticker_pack_download_link_desktop_hint'),
    }))
  })
})
