import type { Ref } from 'vue'
import type { RouteLocationRaw } from 'vue-router'

interface UseReaderFileLoadOptions {
  isReaderLoading: Ref<boolean>
  readerType: 'epub' | 'pdf'
  // The page-specific loader (loadEPub / loadPDF). Kept lazy so it can be
  // re-run from scratch on a foreground retry.
  load: () => Promise<void>
  // Resolved by the page so the literal $t() keys stay greppable.
  getErrorTitle: () => string
  // Builds the error modal's action buttons (contact CS / back to shelf) from
  // the caught error. Optional so non-reader callers can omit it.
  getErrorActions?: (error: unknown) => ErrorHandlerAction[]
  // The page's own useErrorHandler instance, whose modal the page renders.
  handleError: ReturnType<typeof useErrorHandler>['handleError']
  // Repairs what the failed load asked for and resolves whether to retry it.
  // Honoured once per reader, so a repeated failure still reaches the modal.
  recoverLoadError?: (error: unknown) => Promise<boolean>
  // Aborts the wedged in-flight book fetch so the retry doesn't wait out the
  // stall timeout. From the page's own useBookFileLoader instance.
  abortLoad: () => void
  // Runs when the error modal closes; defaults to leaving for the shelf.
  onErrorClose?: () => void
  // A preview's product page, where an unavailable preview sends the user.
  backRoute?: Ref<RouteLocationRaw | undefined>
  // Defaults to true; turn off for a load with no network fetch to wedge.
  isForegroundRetryEnabled?: boolean
}

export default function useReaderFileLoad({
  isReaderLoading,
  readerType,
  load,
  getErrorTitle,
  getErrorActions,
  handleError,
  recoverLoadError,
  abortLoad,
  onErrorClose,
  backRoute,
  isForegroundRetryEnabled = true,
}: UseReaderFileLoadOptions) {
  const { t: $t } = useI18n()
  const localeRoute = useLocaleRoute()

  // Bumped on every attempt so a superseded attempt (e.g. one aborted by a
  // foreground retry) resolves silently instead of flipping loading state or
  // showing an error modal.
  let loadAttempt = 0
  let wasHiddenWhileLoading = false
  let hasRecoveredLoadError = false

  // The loading screen plays a cover animation on its way out, and the pages
  // surface their prompts before it finishes: loadEPub resolves ahead of the
  // isReaderLoading flip below, and PDFReader only mounts after it. Queue those
  // prompts until the screen is actually gone, which the page reports from the
  // transition's own after-leave.
  let hasLoadingScreenLeft = false
  let pendingUntilLoadingScreenLeft: (() => void)[] = []

  function handleLoadingScreenAfterLeave() {
    hasLoadingScreenLeft = true
    const queued = pendingUntilLoadingScreenLeft
    pendingUntilLoadingScreenLeft = []
    queued.forEach(show => show())
  }

  function afterLoadingScreen(show: () => void) {
    // The PDF reader can reach here after the screen has already gone.
    if (hasLoadingScreenLeft) {
      show()
      return
    }
    pendingUntilLoadingScreenLeft.push(show)
  }

  async function tryRecoverLoadError(error: unknown) {
    if (hasRecoveredLoadError || !recoverLoadError) return false
    try {
      return await recoverLoadError(error)
    }
    catch (recoverError) {
      console.warn('Failed to recover reader load error:', recoverError)
      return false
    }
  }

  async function startReaderLoad() {
    const attempt = ++loadAttempt
    hasLoadingScreenLeft = false
    isReaderLoading.value = true
    try {
      await load()
      if (attempt !== loadAttempt) return
      isReaderLoading.value = false
    }
    catch (error) {
      if (attempt !== loadAttempt) return
      if (await tryRecoverLoadError(error)) {
        hasRecoveredLoadError = true
        if (attempt === loadAttempt) startReaderLoad()
        return
      }
      if (attempt !== loadAttempt) return
      await handleError(error, {
        title: getErrorTitle(),
        actions: getErrorActions?.(error),
        customHandlerMap: {
          // ebook-cors' chain RPC is down (e.g. quota exhausted); retryable,
          // so show a try-later message instead of the raw code.
          EVM_RPC_UNAVAILABLE: {
            description: $t('error_reader_book_temporarily_unavailable'),
            isLogError: true,
          },
          // The server can't build a preview of this file; the product page
          // is where the user can still buy it.
          PREVIEW_UNAVAILABLE: {
            description: $t('error_reader_preview_unavailable'),
            onClose: () => {
              navigateTo(backRoute?.value ?? localeRoute({ name: 'shelf' }))
            },
          },
        },
        onClose: onErrorClose ?? (() => {
          navigateTo(localeRoute({ name: 'shelf' }))
        }),
      })
      // Clear the loading state so a dismissed error modal doesn't strand the
      // reader on the loading bar (and so a later foreground resume, which gates
      // on isReaderLoading, doesn't fire a spurious retry). Guarded so a
      // superseded attempt can't clobber a newer one's state.
      if (attempt === loadAttempt) isReaderLoading.value = false
    }
  }

  // iOS WebKit wedges the in-flight cross-origin book fetch when the app is
  // backgrounded, leaving the reader stuck on the loading bar. On foreground,
  // abort the wedged attempt and retry instead of waiting out the stall timeout.
  const visibility = useDocumentVisibility()
  watch(visibility, (state) => {
    if (!isForegroundRetryEnabled) return
    if (state !== 'visible') {
      wasHiddenWhileLoading ||= isReaderLoading.value
      return
    }
    const shouldRetry = wasHiddenWhileLoading && isReaderLoading.value
    wasHiddenWhileLoading = false
    if (!shouldRetry) return
    useLogEvent('book_file_load_retry', { reader: readerType })
    abortLoad()
    startReaderLoad()
  })

  return { startReaderLoad, afterLoadingScreen, handleLoadingScreenAfterLeave }
}
