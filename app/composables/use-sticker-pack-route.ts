import type { RouteLocationRaw } from 'vue-router'

type StickerPackLinkMedium = 'sticker-books' | 'sticker-hero' | 'sticker-intro' | 'sticker-library'

// Link tags only: a UTM here would override the external one carried from the landing URL.
export function useStickerPackRoute() {
  const localeRoute = useLocaleRoute()

  return function getStickerPackRoute(to: RouteLocationRaw, llMedium: StickerPackLinkMedium) {
    const route = localeRoute(to)
    return route && {
      path: route.path,
      query: { ...route.query, ll_medium: llMedium, ll_source: 'stickers' },
      hash: route.hash,
    }
  }
}
