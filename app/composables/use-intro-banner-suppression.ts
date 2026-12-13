// Set by the listing while the Christmas campaign banner takes the intro banners' place,
// so the parent route's tag click leaves their dismissal alone for a banner never shown.
export function useIsIntroBannerSuppressed() {
  return useState('intro-banner-suppressed', () => false)
}
