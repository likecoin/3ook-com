import { useMounted } from '@vueuse/core'

export function useStickerPackCTAMode() {
  const { isNativeBridge } = useAppDetection()

  // The server can't see the bridge or touch support,
  // so nothing is chosen until mount, which keeps hydration stable.
  const isMounted = useMounted()
  return computed(() => {
    if (!isMounted.value) return undefined
    return getStickerPackCTAMode({
      isNativeBridge: isNativeBridge.value,
      isSupported: isNativeFeatureSupported('whatsappStickers'),
      userAgent: navigator.userAgent,
      maxTouchPoints: navigator.maxTouchPoints,
    })
  })
}
