import { until } from '@vueuse/core'
import { getStickerPack } from '~~/shared/constants/sticker-packs'

// Sites outside 3ook.com link here to hand a pack to WhatsApp.
// The link opens the app through its universal / app link,
// and the app adds the pack without showing any sticker page.
const STICKER_PACK_DOWNLOAD_QUERY_KEY = 'sticker_whatsapp'

export function useStickerPackDownloadLink() {
  const route = useRoute()
  const getRouteQuery = useRouteQuery()
  const { t: $t } = useI18n()
  const toast = useToast()
  const { appPlatform } = useAppDetection()
  const mode = useStickerPackCTAMode()
  const { addPack } = useWhatsAppStickers()
  const getStickerPackResultToast = useStickerPackResultToast({
    whatsapp_not_installed: 'sticker_pack_download_link_error_whatsapp_not_installed',
  })
  const { appStoreUrl, googlePlayUrl, params: downloadParams } = useAppDownloadUrls('sticker_pack')

  let isUnmounted = false
  onBeforeUnmount(() => {
    isUnmounted = true
  })

  onMounted(async () => {
    const packId = getRouteQuery(STICKER_PACK_DOWNLOAD_QUERY_KEY)
    if (!packId) return
    const currentMode = await until(mode).toBeTruthy()
    if (isUnmounted) return
    // Desktop keeps the link whole, so it can still be copied to a phone.
    if (currentMode !== 'desktop') {
      // Dropped before acting, so a reload or a back navigation does not add the pack again.
      const { [STICKER_PACK_DOWNLOAD_QUERY_KEY]: _, ...query } = route.query
      await navigateTo({ query }, { replace: true })
      if (isUnmounted) return
    }
    if (!getStickerPack(packId)) return

    const eventParams = { pack_id: packId, platform: appPlatform.value }
    useLogEvent('sticker_pack_download_link', { ...eventParams, mode: currentMode })

    switch (currentMode) {
      case 'native': {
        const result = await addPack(packId)
        // Leaving the page settles the request too, which says nothing about the pack.
        if (isUnmounted) return
        const toastOptions = getStickerPackResultToast(result)
        if (toastOptions) toast.add(toastOptions)
        useLogEvent('sticker_pack_result', { ...eventParams, status: result.status, code: result.code })
        break
      }
      case 'update-app':
        toast.add({
          title: $t('sticker_pack_update_app_hint'),
          icon: 'i-material-symbols-arrow-circle-down-outline-rounded',
          color: 'neutral',
          duration: 0,
          actions: [{
            label: $t('sticker_pack_cta_update_app'),
            to: appPlatform.value === 'android' ? googlePlayUrl : appStoreUrl,
            target: '_blank',
            rel: 'noopener noreferrer',
          }],
        })
        break
      // A phone browser landing here means the app did not take the link,
      // which mostly means it is not installed yet.
      case 'ios':
      case 'android': {
        const [store, url] = currentMode === 'ios'
          ? ['app_store', appStoreUrl]
          : ['google_play', googlePlayUrl]
        useLogEvent('app_download_click', { store, placement: 'sticker_pack', ...downloadParams })
        await navigateTo(url, { external: true })
        break
      }
      default:
        toast.add({
          title: $t('sticker_pack_download_link_desktop_hint'),
          icon: 'i-material-symbols-smartphone-outline-rounded',
          color: 'info',
          duration: 8000,
        })
    }
  })
}
