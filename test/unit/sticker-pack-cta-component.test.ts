import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createStickerPack } from '../helpers/create-sticker-pack'
import StickerPackCTA from '~/components/StickerPackCTA.vue'

const { mockCopy, mockLogEvent, mockQuery, mockToast } = vi.hoisted(() => ({
  mockCopy: vi.fn(),
  mockToast: { add: vi.fn(), remove: vi.fn() },
  mockLogEvent: vi.fn(),
  mockQuery: { value: {} as Record<string, string> },
}))
mockNuxtImport('useLogEvent', () => mockLogEvent)
mockNuxtImport('copyTextToClipboard', () => mockCopy)
mockNuxtImport('useToast', () => () => mockToast)
// Not a real route: the query middleware carries `app` into later navigations.
mockNuxtImport('useRouteQuery', () => () => (key: string) => mockQuery.value[key] || '')

const UA = {
  ios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36',
  desktop: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/130 Safari/537.36',
}
const APP_UA = {
  ios: `${UA.ios} 3ook-com-app/1.3.4 (iOS 18.0) Build/1`,
  android: `${UA.android} 3ook-com-app/1.3.4 (Android 15) Build/1`,
}

const PACK = createStickerPack({ identifier: 'test' })

const postMessage = vi.fn()
const mountedWrappers: { unmount: () => void }[] = []

function t(key: string) {
  return useNuxtApp().$i18n.t(key)
}

function setUserAgent(userAgent: string, maxTouchPoints = 0) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent)
  Object.defineProperty(navigator, 'maxTouchPoints', { value: maxTouchPoints, configurable: true })
}

function setNative(features: string[], userAgent = APP_UA.ios) {
  setUserAgent(userAgent)
  window.ReactNativeWebView = { postMessage }
  window.__nativeBridge = { features }
}

async function mountCTA(pack = PACK) {
  const wrapper = await mountSuspended(StickerPackCTA, { props: { pack } })
  mountedWrappers.push(wrapper)
  await nextTick()
  return wrapper
}

function getSent() {
  return postMessage.mock.calls
    .map(([message]) => JSON.parse(message as string))
    .filter(message => message.type === 'addWhatsAppStickerPack')
}

async function tapAdd(wrapper: Awaited<ReturnType<typeof mountCTA>>) {
  await wrapper.get('button').trigger('click')
}

async function sendResult(detail: Record<string, unknown>) {
  window.dispatchEvent(new CustomEvent('nativeBridgeEvent', {
    detail: { type: 'whatsappStickerPackResult', requestId: getSent().at(-1)!.requestId, ...detail },
  }))
  await flushPromises()
}

function getLoggedEvents(name: string) {
  return mockLogEvent.mock.calls.filter(([eventName]) => eventName === name).map(([, params]) => params)
}

beforeEach(() => {
  postMessage.mockClear()
  mockCopy.mockReset()
  mockLogEvent.mockClear()
  mockToast.add.mockReset().mockReturnValue({ id: 'toast' })
  mockToast.remove.mockClear()
  mockQuery.value = {}
})

afterEach(() => {
  mountedWrappers.splice(0).forEach(wrapper => wrapper.unmount())
  vi.restoreAllMocks()
  Reflect.deleteProperty(navigator, 'maxTouchPoints')
  delete window.ReactNativeWebView
  delete window.__nativeBridge
})

describe('StickerPackCTA in app', () => {
  beforeEach(() => setNative(['whatsappStickers']))

  it('asks for the pack only once tapped', async () => {
    const wrapper = await mountCTA()
    expect(getSent()).toHaveLength(0)

    await tapAdd(wrapper)
    expect(getSent()).toHaveLength(1)
    expect(getSent()[0].manifestUrl).toBe('https://3ook.com/sticker-packs/test/manifest.json')
    expect(getLoggedEvents('sticker_pack_cta_click')).toEqual([
      { pack_id: 'test', platform: 'ios', action: 'add' },
    ])
  })

  it('ignores taps while a request is pending', async () => {
    const wrapper = await mountCTA()
    await tapAdd(wrapper)
    await tapAdd(wrapper)
    expect(getSent()).toHaveLength(1)
    expect(getLoggedEvents('sticker_pack_cta_click')).toHaveLength(1)
  })

  it('asks to confirm in WhatsApp when handed off, never claiming it was added', async () => {
    const wrapper = await mountCTA()
    await tapAdd(wrapper)
    await sendResult({ status: 'handedOff' })

    expect(mockToast.add).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      title: t('sticker_pack_status_handed_off'),
      color: 'info',
    }))
    expect(getLoggedEvents('sticker_pack_result')).toEqual([
      { pack_id: 'test', platform: 'ios', status: 'handedOff', code: undefined },
    ])
  })

  it('confirms an added pack', async () => {
    setNative(['whatsappStickers'], APP_UA.android)
    const wrapper = await mountCTA()
    await tapAdd(wrapper)
    await sendResult({ status: 'added' })

    expect(mockToast.add).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      title: t('sticker_pack_status_added'),
      color: 'success',
    }))
    expect(getLoggedEvents('sticker_pack_result')[0]).toMatchObject({ platform: 'android', status: 'added' })
  })

  it('returns to the tappable state on cancel', async () => {
    const wrapper = await mountCTA()
    await tapAdd(wrapper)
    await sendResult({ status: 'cancelled' })

    expect(mockToast.add).not.toHaveBeenCalled()
    expect(wrapper.get('button').attributes('disabled')).toBeUndefined()
    await tapAdd(wrapper)
    expect(getSent()).toHaveLength(2)
  })

  it('dismisses the earlier toast when tapped again', async () => {
    const wrapper = await mountCTA()
    await tapAdd(wrapper)
    await sendResult({ status: 'error', code: 'download_failed' })
    expect(mockToast.remove).not.toHaveBeenCalled()
    await tapAdd(wrapper)
    expect(mockToast.remove).toHaveBeenCalledExactlyOnceWith('toast')
  })

  it.each([
    ['whatsapp_not_installed', 'sticker_pack_error_whatsapp_not_installed'],
    ['download_failed', 'sticker_pack_error_download_failed'],
    ['invalid_pack', 'sticker_pack_error_generic'],
    ['unknown', 'sticker_pack_error_generic'],
  ])('explains %s', async (code, key) => {
    const wrapper = await mountCTA()
    await tapAdd(wrapper)
    await sendResult({ status: 'error', code })

    expect(mockToast.add).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ title: t(key), color: 'error' }))
    expect(getLoggedEvents('sticker_pack_result')).toEqual([
      { pack_id: 'test', platform: 'ios', status: 'error', code },
    ])
  })

  it('stays quiet when another sticker pack request is already running', async () => {
    const wrapper = await mountCTA()
    await tapAdd(wrapper)
    await sendResult({ status: 'error', code: 'busy' })

    expect(mockToast.add).not.toHaveBeenCalled()
    expect(getLoggedEvents('sticker_pack_result')).toEqual([
      { pack_id: 'test', platform: 'ios', status: 'error', code: 'busy' },
    ])
  })

  it('reports no result when the page is left mid-request', async () => {
    const wrapper = await mountCTA()
    await tapAdd(wrapper)
    mountedWrappers.splice(0).forEach(mounted => mounted.unmount())
    await flushPromises()
    expect(getLoggedEvents('sticker_pack_result')).toHaveLength(0)
    expect(mockToast.add).not.toHaveBeenCalled()
  })
})

describe('StickerPackCTA in older app', () => {
  it('leaves updating to the alert', async () => {
    setNative([])
    const wrapper = await mountCTA()
    expect(wrapper.find('a, button').exists()).toBe(false)
    expect(wrapper.text()).toBe('')
  })
})

describe('StickerPackCTA in browser', () => {
  it.each([
    ['iPhone', UA.ios, 5],
    ['iPadOS', UA.desktop, 5],
  ])('offers the app scheme and the App Store on %s', async (_, userAgent, maxTouchPoints) => {
    setUserAgent(userAgent, maxTouchPoints)
    const wrapper = await mountCTA()

    const hrefs = wrapper.findAll('a').map(link => link.attributes('href')!)
    expect(hrefs).toHaveLength(2)
    expect(hrefs[0]).toBe('com.3ook://stickers/test')
    expect(hrefs[1]).toMatch(/^https:\/\/apps\.apple\.com\/app\/id6757783481\?.*ct=sticker_pack/)
    expect(wrapper.text()).toContain('需要 3ook.com App 1.3.5 或以上版本。安裝後打開 App，在帳戶頁可找到貼紙。')
    expect(wrapper.text()).toContain(t('sticker_pack_ios_older_app_hint'))
  })

  it('sends iOS users back to this page for a pack that is not on the list', async () => {
    setUserAgent(UA.ios)
    const wrapper = await mountCTA({ ...PACK, isListed: false })

    expect(wrapper.text()).toContain('需要 3ook.com App 1.3.5 或以上版本。安裝後返回此頁，按「在 App 開啟」。')
    expect(wrapper.text()).not.toContain('帳戶')
  })

  it('logs the store download of iOS like other download buttons', async () => {
    setUserAgent(UA.ios)
    const wrapper = await mountCTA()
    const [openLink, downloadLink] = wrapper.findAll('a')
    await openLink!.trigger('click')
    await downloadLink!.trigger('click')

    expect(getLoggedEvents('sticker_pack_cta_click')).toEqual([
      { pack_id: 'test', platform: 'web', action: 'open_app' },
      { pack_id: 'test', platform: 'web', action: 'download_app' },
    ])
    expect(getLoggedEvents('app_download_click')).toEqual([
      expect.objectContaining({ store: 'app_store', placement: 'sticker_pack' }),
    ])
  })

  it('opens the app by intent on Android, with Play as fallback', async () => {
    setUserAgent(UA.android)
    const wrapper = await mountCTA()

    const links = wrapper.findAll('a')
    expect(links).toHaveLength(1)
    const href = links[0]!.attributes('href')!
    expect(href).toMatch(/^intent:\/\/3ook\.com\/stickers\/test#Intent;scheme=https;package=land\.liker\.book3app;/)
    expect(wrapper.text()).toContain('安裝後返回此頁，按「在 App 開啟」。')
    const fallbackURL = decodeURIComponent(href.match(/S\.browser_fallback_url=([^;]+);/)![1]!)
    expect(fallbackURL).toMatch(/^https:\/\/play\.google\.com\/store\/apps\/details\?id=land\.liker\.book3app&referrer=.*sticker_pack/)
  })

  it.each([
    [true, 'copy_link_success', 'success'],
    [false, 'copy_link_failed', 'error'],
  ])('offers the page URL to copy on desktop, copied %s', async (isCopied, key, color) => {
    setUserAgent(UA.desktop)
    mockCopy.mockResolvedValue(isCopied)
    const wrapper = await mountCTA()

    expect(wrapper.findAll('a')).toHaveLength(0)
    const input = wrapper.get('input')
    expect(input.element.value).toBe('https://3ook.com/stickers/test')
    expect(input.attributes('readonly')).toBeDefined()

    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(mockCopy).toHaveBeenCalledExactlyOnceWith('https://3ook.com/stickers/test')
    expect(mockToast.add).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ title: t(key), color }))
    expect(getLoggedEvents('sticker_pack_cta_click')).toEqual([
      { pack_id: 'test', platform: 'web', action: 'copy_link' },
    ])
  })

  it('shows the page URL as a QR code once asked on desktop', async () => {
    setUserAgent(UA.desktop)
    const wrapper = await mountCTA()
    const getQRCode = () => document.querySelector<HTMLImageElement>(`img[alt="${t('sticker_pack_qr_code_alt')}"]`)
    expect(getQRCode()).toBeNull()

    await wrapper.get(`button[aria-label="${t('sticker_pack_qr_code_button')}"]`).trigger('click')
    await vi.waitFor(() => expect(getQRCode()).not.toBeNull())
    const { renderSVG } = await import('uqr')
    expect(decodeURIComponent(getQRCode()!.getAttribute('src')!))
      .toBe(`data:image/svg+xml,${renderSVG('https://3ook.com/stickers/test', { border: 4 })}`)
    expect(getLoggedEvents('sticker_pack_cta_click')).toEqual([
      { pack_id: 'test', platform: 'web', action: 'show_qr_code' },
    ])
  })

  it.each([
    ['iOS', UA.ios, /^com\.3ook:/],
    ['Android', UA.android, /^intent:/],
  ])('treats third-party React Native WebView on %s as a browser', async (_, userAgent, hrefPattern) => {
    setNative(['whatsappStickers'], userAgent)
    const wrapper = await mountCTA()
    expect(wrapper.findAll('button')).toHaveLength(0)
    expect(wrapper.findAll('a')[0]!.attributes('href')).toMatch(hrefPattern)
  })

  it('does not ask a browser on ?app=1 to update the app', async () => {
    mockQuery.value = { app: '1' }
    setUserAgent(UA.ios)
    const wrapper = await mountCTA()
    expect(wrapper.findAll('a')).toHaveLength(2)
    expect(wrapper.text()).not.toContain(t('sticker_pack_update_app_hint'))
  })
})

describe('StickerPackCTA before mount', () => {
  // A parent's mounted hook sees the first render, before the update mounting triggers.
  async function mountAndCaptureFirstRender() {
    let html = ''
    const wrapper = await mountSuspended(defineComponent({
      setup() {
        const cta = ref<{ $el: HTMLElement }>()
        onMounted(() => {
          html = cta.value!.$el.outerHTML
        })
        return () => h(StickerPackCTA, { ref: cta, pack: PACK })
      },
    }))
    mountedWrappers.push(wrapper)
    return html
  }

  it('renders the same placeholder whatever the environment', async () => {
    setUserAgent(UA.desktop)
    const html = await mountAndCaptureFirstRender()
    expect(html).not.toBe('')
    expect(html).not.toMatch(/<(a|button|p)[\s>]/)

    setNative(['whatsappStickers'])
    expect(await mountAndCaptureFirstRender()).toBe(html)
  })
})
