// PostHog flag that previews the auto categories before they replace the genre shelves.
export const STORE_CATEGORY_FLAG_KEY = 'store-categories'

const STORE_CATEGORY_FLAG_COOKIE_MAX_AGE = 60 * 60 * 24 * 30

// PostHog is client-only, so the flag rides a cookie to reach SSR and the products API.
export function useStoreCategoryFlagCookie() {
  return useCookie<boolean | null>('store_categories', {
    maxAge: STORE_CATEGORY_FLAG_COOKIE_MAX_AGE,
    sameSite: 'lax',
  })
}

// Read once per page load, so SSR, hydration and later navigation all agree;
// a flag change from PostHog takes effect on the next load.
export function useIsStoreCategoryEnabled() {
  return useState('store-category-enabled', () => useStoreCategoryFlagCookie().value === true)
}
