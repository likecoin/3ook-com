import { useEventListener } from '@vueuse/core'

const RESULT_STATUSES = ['handedOff', 'added', 'cancelled', 'error'] as const
const ERROR_CODES = [
  'whatsapp_not_installed',
  'invalid_pack',
  'download_failed',
  'unsupported',
  'busy',
  'unknown',
] as const

type StickerPackResultStatus = (typeof RESULT_STATUSES)[number]
export type StickerPackErrorCode = (typeof ERROR_CODES)[number]

export interface StickerPackResult {
  status: StickerPackResultStatus
  code?: StickerPackErrorCode
  message?: string
}

const REQUEST_TIMEOUT_SECONDS = 5 * 60

function errorResult(code: StickerPackErrorCode, message?: string): StickerPackResult {
  return message ? { status: 'error', code, message } : { status: 'error', code }
}

// Not every WebView has crypto.randomUUID, and the ID only needs to be unique per page.
function createRequestId(): string {
  return globalThis.crypto?.randomUUID?.()
    ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
}

function parseResult(detail: Record<string, unknown>): StickerPackResult {
  const { message } = detail
  const status = RESULT_STATUSES.find(value => value === detail.status)
  if (!status) return errorResult('unknown')
  if (status !== 'error') return { status }
  return errorResult(
    ERROR_CODES.find(value => value === detail.code) ?? 'unknown',
    typeof message === 'string' ? message : undefined,
  )
}

export function useWhatsAppStickers() {
  const baseURL = useRuntimeConfig().public.baseURL
  // Other apps built on React Native expose the same WebView object.
  const { isNativeBridge } = useAppDetection()
  // Resolved on mount, not in setup: the server can't see `window`.
  const isSupported = ref(false)
  const isPending = ref(false)
  let pendingRequest: { id: string, settle: (result: StickerPackResult) => void } | null = null

  onMounted(() => {
    isSupported.value = isNativeBridge.value && isNativeFeatureSupported('whatsappStickers')
  })

  function addPack(packId: string): Promise<StickerPackResult> {
    if (!isSupported.value) return Promise.resolve(errorResult('unsupported'))
    if (isPending.value) return Promise.resolve(errorResult('busy'))
    const requestId = createRequestId()
    isPending.value = true
    return new Promise((resolve) => {
      // The user leaves for WhatsApp, so only foreground time counts.
      // Ticks rather than a clock: timers may be suspended while time moves on.
      let remainingSeconds = REQUEST_TIMEOUT_SECONDS
      const timer = setInterval(() => {
        if (document.visibilityState !== 'visible') return
        remainingSeconds -= 1
        if (remainingSeconds <= 0) settle(errorResult('unknown', 'Request timed out'))
      }, 1000)
      function settle(result: StickerPackResult) {
        clearInterval(timer)
        pendingRequest = null
        isPending.value = false
        resolve(result)
      }
      pendingRequest = { id: requestId, settle }
      try {
        postToNative({
          type: 'addWhatsAppStickerPack',
          requestId,
          manifestUrl: `${baseURL}/sticker-packs/${encodeURIComponent(packId)}/manifest.json`,
        })
      }
      catch (error) {
        settle(errorResult('unknown', error instanceof Error ? error.message : String(error)))
      }
    })
  }

  useEventListener('nativeBridgeEvent', (event) => {
    const detail = event.detail
    if (detail?.type !== 'whatsappStickerPackResult') return
    // A result for an earlier request, e.g. from before a WebView reload, is not ours.
    if (!pendingRequest || detail.requestId !== pendingRequest.id) return
    pendingRequest.settle(parseResult(detail))
  })

  onBeforeUnmount(() => {
    pendingRequest?.settle(errorResult('unknown', 'Unmounted'))
  })

  return { isSupported, isPending, addPack }
}
