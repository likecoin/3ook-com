import { useDocumentVisibility, useIntervalFn } from '@vueuse/core'

const NOW_REFRESH_INTERVAL_MS = 60_000

// `now` is left alone until mount, so the server and the first client render agree.
export function useLiveNow(now: { value: Date | undefined }) {
  let isMounted = false
  function refreshNow() {
    now.value = new Date()
  }

  // The app's WebView can outlive a campaign, and its timers pause in the background.
  const { resume: startRefreshing } = useIntervalFn(refreshNow, NOW_REFRESH_INTERVAL_MS, { immediate: false })
  onMounted(() => {
    isMounted = true
    refreshNow()
    startRefreshing()
  })
  const visibility = useDocumentVisibility()
  watch(visibility, (state) => {
    if (state === 'visible' && isMounted) refreshNow()
  })
}
