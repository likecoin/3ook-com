import { getPostHogPersistenceKey, getPostHogScriptConfig } from '~~/shared/utils/posthog-config'

// Hands a first-time visitor's server-assigned device ID to PostHog,
// so both sides bucket the same ID. Runs before the PostHog script reads its config.
export default defineNuxtPlugin({
  name: 'store-category-experiment',
  enforce: 'pre',
  setup() {
    const assignment = useStoreCategoryExperimentAssignment().value
    if (!assignment?.isNewDevice) return
    const posthogConfig = getPostHogScriptConfig(useRuntimeConfig().public)
    if (!posthogConfig?.apiKey) return
    try {
      // Safari can drop the cookie but keep this copy, whose identity must win.
      if (localStorage.getItem(getPostHogPersistenceKey(posthogConfig.apiKey))) return
    }
    catch {
      return
    }
    posthogConfig.config = { ...posthogConfig.config, bootstrap: { distinctID: assignment.deviceId } }
  },
})
