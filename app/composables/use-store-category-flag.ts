import {
  STORE_CATEGORY_EXPERIMENT_KEY,
  type StoreCategoryExperimentAssignment,
} from '~~/shared/constants/store-category-experiment'

// PostHog flag that lets staff preview the auto categories, whatever their experiment group.
export const STORE_CATEGORY_FLAG_KEY = 'store-categories'

const STORE_CATEGORY_FLAG_COOKIE_MAX_AGE = 60 * 60 * 24 * 30

// PostHog is client-only, so the flag rides a cookie to reach SSR and the products API.
export function useStoreCategoryFlagCookie() {
  return useCookie<boolean | null>('store_categories', {
    maxAge: STORE_CATEGORY_FLAG_COOKIE_MAX_AGE,
    sameSite: 'lax',
  })
}

export function useStoreCategoryExperimentAssignment() {
  return useState<StoreCategoryExperimentAssignment | null>(
    'store-category-experiment',
    () => useRequestEvent()?.context.storeCategoryExperiment ?? null,
  )
}

// Snapshotted with the version it turns on, as the cookie can be cleared while that stays on screen.
function useIsStoreCategoryPreview() {
  return useState('store-category-preview', () => useStoreCategoryFlagCookie().value === true)
}

// Read once per page load, so SSR, hydration and later navigation all agree;
// a flag change from PostHog takes effect on the next load.
export function useIsStoreCategoryEnabled() {
  const isPreview = useIsStoreCategoryPreview()
  const assignment = useStoreCategoryExperimentAssignment()
  return useState('store-category-enabled', () => isPreview.value || assignment.value?.variant === 'test')
}

// Search headers count although they hide the pills:
// only the control group gets one for a plain ?genre=, so skipping them would skew the groups.
export function useStoreCategoryExperimentExposure({ enabled }: { enabled: MaybeRefOrGetter<boolean> }) {
  const isPreview = useIsStoreCategoryPreview()
  const variant = useStoreCategoryExperimentAssignment().value?.variant
  useABTest({
    experimentKey: STORE_CATEGORY_EXPERIMENT_KEY,
    enabled: () => !!variant && !isPreview.value && toValue(enabled),
    renderedVariant: variant,
  })
}
