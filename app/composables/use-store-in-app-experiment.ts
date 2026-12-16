export const STORE_IN_APP_EXPERIMENT_KEY = 'store-in-app'

const TEST_VARIANT = 'test'

export function useStoreInAppExperiment() {
  const { isApp } = useAppDetection()
  const { isVariant } = useABTest({
    experimentKey: STORE_IN_APP_EXPERIMENT_KEY,
    enabled: isApp,
  })

  // The web is never in the experiment, so only the app reads the flag.
  const isStoreVisibleInApp = computed(() => !isApp.value || isVariant(TEST_VARIANT))

  async function fetchIsStoreVisibleInApp() {
    if (!isApp.value) return true
    // PostHog answers the reactive read from persisted flags at once, while the
    // awaited read waits for this session's request and may time out to null.
    if (isStoreVisibleInApp.value) return true
    const variant = await fetchFeatureFlagVariant(STORE_IN_APP_EXPERIMENT_KEY)
    return variant === TEST_VARIANT
  }

  return { isStoreVisibleInApp, fetchIsStoreVisibleInApp }
}
