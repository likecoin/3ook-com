type PostHogClient = Parameters<Parameters<ReturnType<typeof useScriptPostHog>['onLoaded']>[0]>[0]['posthog']

// Awaitable flag read for code paths that decide once (e.g. route guards)
// instead of reacting. Resolves `fallback` on the server (PostHog is
// client-only) and on timeout, so callers never hang on a blocked script.
function fetchFeatureFlag<T>(
  read: (posthog: PostHogClient) => T,
  fallback: T,
  timeoutMs: number,
) {
  if (import.meta.server) return Promise.resolve(fallback)

  const { onLoaded } = useScriptPostHog()
  return new Promise<T>((resolve) => {
    let settled = false
    let unsubscribe: (() => void) | undefined
    const settle = (value: T) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      unsubscribe?.()
      resolve(value)
    }

    const timer = setTimeout(() => settle(fallback), timeoutMs)
    onLoaded(({ posthog }) => {
      unsubscribe = posthog.onFeatureFlags(() => {
        settle(read(posthog))
      })
      // onFeatureFlags fires synchronously when flags are already loaded, so it
      // may settle before unsubscribe was assigned — clean up the listener here.
      if (settled) unsubscribe?.()
    })
  })
}

export function fetchFeatureFlagEnabled(flag: string, { timeoutMs = 3000 } = {}) {
  return fetchFeatureFlag(posthog => posthog.isFeatureEnabled(flag) ?? false, false, timeoutMs)
}

// Resolves the variant name (e.g. 'control' / 'test'), or null when the flag
// is not a multivariate string. `isFeatureEnabled` is true for every variant.
export function fetchFeatureFlagVariant(flag: string, { timeoutMs = 3000 } = {}) {
  return fetchFeatureFlag<string | null>(
    (posthog) => {
      const variant = posthog.getFeatureFlag(flag)
      return typeof variant === 'string' ? variant : null
    },
    null,
    timeoutMs,
  )
}

export function useFeatureFlagEnabled(flag: string) {
  const isEnabled = ref<boolean | undefined>(undefined)
  const { onLoaded } = useScriptPostHog()
  let unsubscribe: (() => void) | undefined

  onLoaded(({ posthog }) => {
    isEnabled.value = posthog.isFeatureEnabled(flag)
    unsubscribe = posthog.onFeatureFlags(() => {
      isEnabled.value = posthog.isFeatureEnabled(flag)
    })
  })

  onScopeDispose(() => {
    unsubscribe?.()
  })

  return isEnabled
}
