// PostHog experiment comparing the auto categories (test) with the genre shelves (control).
export const STORE_CATEGORY_EXPERIMENT_KEY = 'store-category-experiment'

export type StoreCategoryExperimentVariant = 'control' | 'test'

export interface StoreCategoryExperimentAssignment {
  variant: StoreCategoryExperimentVariant
  deviceId: string
  // The visitor has no PostHog identity yet, so the browser must adopt `deviceId`.
  isNewDevice: boolean
}
