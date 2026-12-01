// Names and store page ids of the publishers an affiliate curates from.
export function useAffiliatePublishers(wallets: MaybeRefOrGetter<string[]>) {
  const queryCache = useQueryCache()
  const infoQueries = useLikerInfosByWalletAddressesQuery(wallets)

  const likerIds = computed(() => infoQueries.value.map(({ data }) => data?.likerId || ''))
  watch(likerIds, (ids, previousIds = []) => {
    ids.filter(id => !previousIds.includes(id)).forEach(id => prefetchAffiliateStoreConfig(queryCache, id))
  }, { immediate: true })

  const publishers = computed(() => toValue(wallets).map((wallet, index) => {
    const info = infoQueries.value[index]?.data
    const config = info?.likerId
      ? getAffiliateStoreConfigByLikerIdFromCache(queryCache, info.likerId)
      : null
    return {
      wallet,
      name: info?.displayName || shortenWalletAddress(wallet),
      // Left out when the store page is, or may be, the publisher's own curated list,
      // which is not the full catalogue these links promise.
      likerId: config?.active === false ? info?.handle || info?.likerId : undefined,
    }
  }))

  const isPending = computed(() => infoQueries.value.some(query => query.isPending))

  return { publishers, isPending }
}
