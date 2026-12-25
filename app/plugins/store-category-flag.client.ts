// Mirrors the PostHog flag into the cookie that useIsStoreCategoryEnabled reads.
export default defineNuxtPlugin(() => {
  const cookie = useStoreCategoryFlagCookie()
  const isFlagEnabled = useFeatureFlagEnabled(STORE_CATEGORY_FLAG_KEY)
  watch(isFlagEnabled, (isEnabled) => {
    cookie.value = isEnabled ? true : null
  })
})
