import { describe, expect, it } from 'vitest'
import {
  getStickerPackAndroidIntentURL,
  getStickerPackAppSchemeURL,
  getStickerPackCTAMode,
} from '~/utils/sticker-pack-cta'
import { APP_DOWNLOAD_PLACEMENTS } from '~/composables/use-app-download-urls'
import { GOOGLE_PLAY_URL } from '~/utils/app-store'

const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const MAC_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'
const WINDOWS_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36'

function mode(overrides: Partial<Parameters<typeof getStickerPackCTAMode>[0]>) {
  return getStickerPackCTAMode({
    isNativeWebView: false,
    isSupported: false,
    userAgent: WINDOWS_UA,
    maxTouchPoints: 0,
    ...overrides,
  })
}

describe('getStickerPackCTAMode', () => {
  it('returns native in the WebView when supported', () => {
    expect(mode({ isNativeWebView: true, isSupported: true })).toBe('native')
  })

  it('returns update-app in the WebView when unsupported', () => {
    expect(mode({ isNativeWebView: true, isSupported: false })).toBe('update-app')
  })

  it('never returns update-app outside the WebView', () => {
    for (const userAgent of [IPHONE_UA, ANDROID_UA, MAC_UA, WINDOWS_UA]) {
      expect(mode({ userAgent, isSupported: false })).not.toBe('update-app')
    }
  })

  it('detects iPhone as ios', () => {
    expect(mode({ userAgent: IPHONE_UA })).toBe('ios')
  })

  it('treats iPadOS Safari (Macintosh UA with touch) as ios', () => {
    expect(mode({ userAgent: MAC_UA, maxTouchPoints: 5 })).toBe('ios')
  })

  it('treats a Mac without touch as desktop', () => {
    expect(mode({ userAgent: MAC_UA, maxTouchPoints: 0 })).toBe('desktop')
  })

  it('detects Android', () => {
    expect(mode({ userAgent: ANDROID_UA })).toBe('android')
  })

  it('falls back to desktop', () => {
    expect(mode({})).toBe('desktop')
  })
})

describe('sticker pack URLs', () => {
  it('builds the app scheme URL', () => {
    expect(getStickerPackAppSchemeURL('abc-1')).toBe('com.3ook://stickers/abc-1')
  })

  it('builds the Android intent URL with an encoded Play fallback', () => {
    const fallback = `${GOOGLE_PLAY_URL}&referrer=${encodeURIComponent('utm_source=3ookcom&utm_campaign=sticker_pack')}`
    expect(getStickerPackAndroidIntentURL('abc-1', fallback)).toBe(
      `intent://3ook.com/stickers/abc-1#Intent;scheme=https;package=land.liker.book3app;S.browser_fallback_url=${encodeURIComponent(fallback)};end`,
    )
  })

  it('encodes ids so they cannot break out of the URL', () => {
    expect(getStickerPackAppSchemeURL('a/b?c#d')).toBe('com.3ook://stickers/a%2Fb%3Fc%23d')
    expect(getStickerPackAndroidIntentURL('x;end#', 'https://x.test')).toContain('/stickers/x%3Bend%23#Intent;')
  })
})

describe('sticker_pack placement', () => {
  it('is a registered download placement', () => {
    expect(APP_DOWNLOAD_PLACEMENTS).toContain('sticker_pack')
  })
})
