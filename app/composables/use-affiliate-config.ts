import type { AffiliatePublicConfig } from '~~/shared/types/affiliate'

function omitKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([k]) => k !== key))
}

// Fetched for every visitor, not just Plus members: non-members are shown the
// member price too, which an opted-out affiliate link must hide.
export function useAffiliateConfig(affiliateId: MaybeRefOrGetter<string | undefined>) {
  // Keyed by affiliate, so callers with different affiliates never evict or wait on each other.
  // A null result marks a failed lookup, which the next fresh caller retries.
  const results = useState<Record<string, AffiliatePublicConfig | null>>('affiliate-config-results', () => ({}))
  const pendingFroms = useState<Record<string, true>>('affiliate-config-pending', () => ({}))

  async function fetchConfig() {
    const fromValue = toValue(affiliateId)
    const likerId = parseLikerIdHandle(fromValue)
    if (!fromValue || !likerId || results.value[fromValue] || pendingFroms.value[fromValue]) return
    pendingFroms.value = { ...pendingFroms.value, [fromValue]: true }
    results.value = omitKey(results.value, fromValue)
    let config: AffiliatePublicConfig | null = null
    try {
      config = await $fetch<AffiliatePublicConfig>(
        `/api/affiliate/${encodeURIComponent(likerId)}`,
      )
    }
    catch (error) {
      logRequestError('[AffiliateConfig] Failed to fetch:', error)
    }
    finally {
      results.value = { ...results.value, [fromValue]: config }
      pendingFroms.value = omitKey(pendingFroms.value, fromValue)
    }
  }

  // Client only: an unawaited SSR fetch would serialize the lookup as pending,
  // and the client watcher would then skip the fetch for good.
  if (import.meta.client) {
    watchImmediate(() => toValue(affiliateId), () => fetchConfig())
  }

  // `undefined` until this caller's affiliate is settled, then its config, or null if the lookup failed.
  const settledConfig = computed(() => {
    const fromValue = toValue(affiliateId)
    if (!fromValue || !parseLikerIdHandle(fromValue)) return null
    return fromValue in results.value ? results.value[fromValue] : undefined
  })

  return {
    config: computed(() => settledConfig.value ?? null),
    settledConfig,
    fetchConfig,
  }
}
