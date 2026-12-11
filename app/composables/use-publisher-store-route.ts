import { getStorePublisherRouteName, type StoreListingRouteName } from '~~/shared/constants/store-routes'
import { DEFAULT_FROM_CHANNEL } from '~~/shared/utils/liker-id'

// Routes our own links take into a publisher's store page.
// Without a referrer of its own, such a link names our channel,
// so it neither credits the publisher as affiliate nor withholds the Plus discount.
type PublisherStoreRouteOptions = {
  listingRouteName?: StoreListingRouteName
  referrer?: string
} & ({ likerId: string, wallet?: string } | { likerId?: string, wallet: string })

export function usePublisherStoreRoute() {
  const localeRoute = useLocaleRoute()
  const getRouteQuery = useRouteQuery()

  function getPublisherStoreRoute({ likerId, wallet, listingRouteName = 'store', referrer }: PublisherStoreRouteOptions) {
    const from = getRouteQuery('from') || referrer || DEFAULT_FROM_CHANNEL
    if (likerId) {
      return localeRoute({
        name: getStorePublisherRouteName(listingRouteName),
        params: { userId: likerId },
        query: { from },
      })
    }
    return localeRoute({ name: listingRouteName, query: { owner_wallet: wallet, from } })
  }

  return { getPublisherStoreRoute }
}
