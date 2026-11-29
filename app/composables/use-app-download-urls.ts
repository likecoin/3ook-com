import { APP_STORE_PROVIDER_TOKEN, APP_STORE_URL, GOOGLE_PLAY_URL } from '~/utils/app-store'

// Builds App Store / Google Play download links that carry install attribution.
// Live UTM (from usePostHogAttribution) wins; a static per-CTA `placement` tag
// is the fallback so organic clicks are still attributed to where they came
// from. Google Play reads the encoded `referrer` via the Install Referrer API;
// Apple campaign tokens (pt/ct) surface in App Store Connect App Analytics only.

export const APP_DOWNLOAD_PLACEMENTS = [
  'about',
  'app_page_hero',
  'app_page_cta',
  'app_download',
  'sticker_pack',
] as const
export type AppDownloadPlacement = (typeof APP_DOWNLOAD_PLACEMENTS)[number]
export type AppDownloadStore = 'app_store' | 'google_play'

const STATIC_SOURCE = '3ookcom'
const STATIC_MEDIUM = 'app_download'

export function useAppDownloadUrls(placement: AppDownloadPlacement) {
  const { lastTouch: attribution } = usePostHogAttribution()
  const getRouteQuery = useRouteQuery()

  const utmCampaign = attribution.utm_campaign || placement
  const params: Record<string, string> = {
    utm_source: attribution.utm_source || STATIC_SOURCE,
    utm_medium: attribution.utm_medium || STATIC_MEDIUM,
    utm_campaign: utmCampaign,
  }
  // Carry through finer-grained attribution when the session has it.
  for (const key of ['utm_content', 'utm_term', 'gclid', 'gad_source', 'fbclid'] as const) {
    if (attribution[key]) params[key] = attribution[key]
  }
  // Affiliate/channel id rides the referrer as its own `from` key (never folded
  // into utm) so the native shell can credit an affiliate-driven install.
  const affiliateFrom = getRouteQuery('from')
  if (affiliateFrom) params.from = affiliateFrom

  // Play wants the whole UTM string as one URL-encoded `referrer` value.
  const referrer = encodeURIComponent(new URLSearchParams(params).toString())
  const googlePlayUrl = `${GOOGLE_PLAY_URL}&referrer=${referrer}`

  // Apple `ct` is free campaign text, <=40 chars, kept equal to utm_campaign
  // so App Store Connect and PostHog report the same campaign name;
  // per-source splits live on app_download_click. `pt` is the provider token,
  // `mt=8` marks it an app link.
  const ct = utmCampaign.replace(/[^\w-]/g, '_').slice(0, 40)
  const appStoreParams = new URLSearchParams({ pt: APP_STORE_PROVIDER_TOKEN, ct, mt: '8' })
  const appStoreUrl = `${APP_STORE_URL}?${appStoreParams.toString()}`

  // `params` is also reported on app_download_click,
  // so clicks and installs can be matched on the same values.
  return { appStoreUrl, googlePlayUrl, params }
}
