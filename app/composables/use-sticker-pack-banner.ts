import { useDocumentVisibility, useIntervalFn, useStorage } from '@vueuse/core'
import type { StickerPack } from '~~/shared/types/sticker-pack'
import { stickerPacks } from '~~/shared/constants/sticker-packs'

const STICKER_PACK_BANNER_DISMISSED_KEY = '3ook_sticker_pack_banner_dismissed'
const NOW_REFRESH_INTERVAL_MS = 60_000

export function getActiveStickerPack(packs: StickerPack[], now: Date, dismissedIds: string[]): StickerPack | undefined {
  return packs.find(({ isListed, startsAt, endsAt, manifest }) => (
    isListed
    && (!startsAt || new Date(startsAt) <= now)
    && (!endsAt || now < new Date(endsAt))
    && !dismissedIds.includes(manifest.identifier)
  ))
}

export function useStickerPackBanner() {
  const { isNativeBridge } = useAppDetection()
  const dismissedIds = useStorage(STICKER_PACK_BANNER_DISMISSED_KEY, [] as string[])

  // Unset until mount, so the server and the first client render agree on no banner.
  const now = shallowRef<Date>()
  function refreshNow() {
    now.value = new Date()
  }

  // The app's WebView can outlive a campaign, and its timers pause in the background.
  const { resume: startRefreshing } = useIntervalFn(refreshNow, NOW_REFRESH_INTERVAL_MS, { immediate: false })
  onMounted(() => {
    refreshNow()
    startRefreshing()
  })
  const visibility = useDocumentVisibility()
  watch(visibility, (state) => {
    if (state === 'visible' && now.value) refreshNow()
  })

  const pack = computed(() => {
    if (!now.value || !isNativeBridge.value) return undefined
    return getActiveStickerPack(stickerPacks, now.value, dismissedIds.value)
  })

  function dismiss() {
    if (!pack.value) return
    dismissedIds.value = [...dismissedIds.value, pack.value.manifest.identifier]
  }

  return { pack, dismiss }
}
