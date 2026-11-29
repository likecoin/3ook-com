import { ANDROID_PACKAGE_NAME } from '~/utils/app-store'

export type StickerPackCTAMode = 'native' | 'update-app' | 'ios' | 'android' | 'desktop'

interface StickerPackCTAInput {
  isNativeWebView: boolean
  isSupported: boolean
  userAgent: string
  maxTouchPoints: number
}

export function getStickerPackCTAMode({
  isNativeWebView,
  isSupported,
  userAgent,
  maxTouchPoints,
}: StickerPackCTAInput): StickerPackCTAMode {
  if (isNativeWebView) return isSupported ? 'native' : 'update-app'
  // iPadOS Safari reports a Macintosh UA, so touch support tells it from a Mac.
  const isIOS = (
    /iPhone|iPad|iPod/i.test(userAgent)
    || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1)
  )
  if (isIOS) return 'ios'
  if (/Android/i.test(userAgent)) return 'android'
  return 'desktop'
}

export function getStickerPackAppSchemeURL(packId: string): string {
  return `com.3ook://stickers/${encodeURIComponent(packId)}`
}

export function getStickerPackAndroidIntentURL(packId: string, fallbackURL: string): string {
  const id = encodeURIComponent(packId)
  return `intent://3ook.com/stickers/${id}#Intent;scheme=https;package=${ANDROID_PACKAGE_NAME};S.browser_fallback_url=${encodeURIComponent(fallbackURL)};end`
}
