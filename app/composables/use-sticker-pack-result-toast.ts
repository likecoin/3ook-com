import type { StickerPackErrorCode, StickerPackResult } from '~/composables/use-whatsapp-stickers'

const ERROR_MESSAGE_KEYS: Partial<Record<StickerPackErrorCode, string>> = {
  whatsapp_not_installed: 'sticker_pack_error_whatsapp_not_installed',
  download_failed: 'sticker_pack_error_download_failed',
}

// Callers outside the sticker page override error messages that point back to it.
export function useStickerPackResultToast(
  errorMessageKeys: Partial<Record<StickerPackErrorCode, string>> = {},
) {
  const { t: $t } = useI18n()
  const messageKeys = { ...ERROR_MESSAGE_KEYS, ...errorMessageKeys }

  return function getStickerPackResultToast({ status, code }: StickerPackResult) {
    switch (status) {
      case 'handedOff':
        return {
          title: $t('sticker_pack_status_handed_off'),
          duration: 8000,
          icon: 'i-material-symbols-info-rounded',
          color: 'info' as const,
        }
      case 'added':
        return {
          title: $t('sticker_pack_status_added'),
          duration: 3000,
          icon: 'i-material-symbols-check-circle',
          color: 'success' as const,
        }
      case 'error':
        if (code === 'busy') return undefined
        return {
          title: $t(messageKeys[code || 'unknown'] || 'sticker_pack_error_generic'),
          duration: 8000,
          icon: 'i-material-symbols-error-circle-rounded',
          color: 'error' as const,
        }
      default:
        return undefined
    }
  }
}
