import type { StoreCategoryExperimentAssignment } from '~~/shared/constants/store-category-experiment'
import { getPostHogScriptConfig } from '~~/shared/utils/posthog-config'

declare module 'h3' {
  interface H3EventContext {
    storeCategoryExperiment?: StoreCategoryExperimentAssignment
  }
}

// Assigned before rendering, so even a first visit gets its own version from the first paint.
export default defineEventHandler(async (event) => {
  if (event.method !== 'GET' || !getRequestHeader(event, 'accept')?.includes('text/html')) return
  const { apiKey, apiHost } = getPostHogScriptConfig(useRuntimeConfig().public) ?? {}
  if (!apiKey || !apiHost) return
  event.context.storeCategoryExperiment = await assignStoreCategoryExperiment(event, { apiKey, apiHost })
})
