import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createStickerPack } from '../helpers/create-sticker-pack'
import StickerPackUpdateAlert from '~/components/StickerPackUpdateAlert.vue'

const { mockLogEvent } = vi.hoisted(() => ({ mockLogEvent: vi.fn() }))
mockNuxtImport('useLogEvent', () => mockLogEvent)

const APP_UA = {
  ios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) 3ook-com-app/1.3.4 (iOS 18.0) Build/1',
  android: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) 3ook-com-app/1.3.4 (Android 15) Build/1',
}

function setNative(features: string[], userAgent: string) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent)
  window.ReactNativeWebView = { postMessage: vi.fn() }
  window.__nativeBridge = { features }
}

async function mountAlert() {
  const wrapper = await mountSuspended(StickerPackUpdateAlert, {
    props: { pack: createStickerPack({ identifier: 'test' }) },
  })
  await nextTick()
  return wrapper
}

beforeEach(() => mockLogEvent.mockClear())

afterEach(() => {
  vi.restoreAllMocks()
  delete window.ReactNativeWebView
  delete window.__nativeBridge
})

describe('StickerPackUpdateAlert', () => {
  it.each([
    ['ios', APP_UA.ios, 'https://apps.apple.com/app/id6757783481?', 'ct=sticker_pack'],
    ['android', APP_UA.android, 'https://play.google.com/store/apps/details?id=land.liker.book3app&', 'sticker_pack'],
  ])('links older %s app to its store', async (platform, userAgent, storeURL, campaign) => {
    setNative([], userAgent)
    const wrapper = await mountAlert()

    expect(wrapper.text()).toContain(useNuxtApp().$i18n.t('sticker_pack_update_app_hint'))
    const links = wrapper.findAll('a')
    expect(links).toHaveLength(1)
    expect(links[0]!.attributes('href')).toContain(storeURL)
    expect(links[0]!.attributes('href')).toContain(campaign)

    await links[0]!.trigger('click')
    expect(mockLogEvent).toHaveBeenCalledExactlyOnceWith('sticker_pack_cta_click', {
      pack_id: 'test',
      platform,
      action: 'update_app',
    })
  })

  it('stays hidden in an app that supports stickers', async () => {
    setNative(['whatsappStickers'], APP_UA.ios)
    expect((await mountAlert()).text()).toBe('')
  })

  it('stays hidden in a browser', async () => {
    expect((await mountAlert()).text()).toBe('')
  })
})
