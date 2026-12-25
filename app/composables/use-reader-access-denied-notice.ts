const READER_NOTICE_QUERY_KEY = 'reader_notice'
const READER_ACCESS_DENIED_NOTICE = 'access-denied'

/**
 * Tells a signed-in reader why a book they can't open sent them to the shelf,
 * e.g. a publisher signed in with a wallet that doesn't own the book.
 */
export function useReaderAccessDeniedNotice() {
  const { t: $t } = useI18n()
  const toast = useToast()
  const getRouteQuery = useRouteQuery()
  // A reject during hydration reloads the document before any toast can show,
  // so it tags the redirect for the shelf to read back on its own first render.
  const isHydrating = import.meta.client && useNuxtApp().isHydrating

  function showNotice() {
    toast.add({
      title: $t('reader_access_denied_toast_title'),
      description: $t('reader_access_denied_toast_description'),
      icon: 'i-material-symbols-lock-outline',
      color: 'neutral',
    })
  }

  // Returns the query the redirect to the shelf must carry.
  function notifyReaderAccessDenied(): Record<string, string> {
    if (isHydrating) return { [READER_NOTICE_QUERY_KEY]: READER_ACCESS_DENIED_NOTICE }
    showNotice()
    return {}
  }

  function catchReaderAccessDeniedRedirect() {
    if (!isHydrating) return
    if (getRouteQuery(READER_NOTICE_QUERY_KEY) !== READER_ACCESS_DENIED_NOTICE) return
    showNotice()
  }

  return { notifyReaderAccessDenied, catchReaderAccessDeniedRedirect }
}
