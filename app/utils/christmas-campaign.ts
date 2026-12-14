import type { PlusUpsellSource } from '~~/shared/constants/analytics'
import { getIsInFreeTrialWindow } from '~~/shared/utils/pricing'

export const CHRISTMAS_CAMPAIGN_UTM_CAMPAIGN = 'christmas-2026'

export type ChristmasCampaignBannerState = 'hidden' | 'pending' | 'shown'

// The banner promises a free trial, so it runs exactly while web trials are free,
// and only to readers whom /member would grant one (see `getPlusTrialPeriod`).
// `pending` means only the referring affiliate's config is left to decide.
export function getChristmasCampaignBannerState({
  canStartSubscribeFlow,
  isPlus,
  isExpiredLikerPlus,
  isAffiliateConfigLoading = false,
  isAffiliateGiftOnTrialDisabled = false,
  now = Date.now(),
}: {
  // /member bounces readers who cannot subscribe here, e.g. an app shell without IAP.
  canStartSubscribeFlow: boolean
  isPlus: boolean
  isExpiredLikerPlus: boolean
  isAffiliateConfigLoading?: boolean
  isAffiliateGiftOnTrialDisabled?: boolean
  now?: number
}): ChristmasCampaignBannerState {
  if (
    !getIsInFreeTrialWindow(now)
    || !canStartSubscribeFlow
    || isPlus
    || isExpiredLikerPlus
  ) return 'hidden'
  if (isAffiliateConfigLoading) return 'pending'
  return isAffiliateGiftOnTrialDisabled ? 'hidden' : 'shown'
}

// One promo at a time: the campaign banner replaces the intro banners while it shows.
// Pending holds them back too, so the slot fills once instead of swapping banners.
export function getIsIntroBannerSuppressed(state: ChristmasCampaignBannerState): boolean {
  return state !== 'hidden'
}

// Only the server render holds a slot, and only where it expects the banner.
// A referring affiliate may still rule the banner out after mount, so its pages hold none:
// collapsing an empty slot jumps further than inserting the banner late.
export function getIsChristmasCampaignSlotReserved({
  isMounted,
  isPlaceable,
  hasServerHint,
  hasAffiliateFrom,
}: {
  isMounted: boolean
  isPlaceable: boolean
  hasServerHint: boolean
  hasAffiliateFrom: boolean
}): boolean {
  return (
    !isMounted
    && isPlaceable
    && hasServerHint
    && !hasAffiliateFrom
  )
}

// Shared with the slot so the banner lands in it without a jump.
export const CHRISTMAS_CAMPAIGN_BANNER_HEIGHT_CLASS = 'h-35 tablet:h-44 laptop:h-56'

export type LimitedOfferBadge = 'paid-trial' | 'christmas-free-trial'

// A free trial only counts as a limited offer while the campaign runs, so its label carries the end date.
export function getLimitedOfferBadge({
  isPaidTrial,
  trialPeriodDays,
  isExcluded,
  now = Date.now(),
}: {
  isPaidTrial: boolean
  trialPeriodDays?: number
  isExcluded: boolean
  now?: number
}): LimitedOfferBadge | undefined {
  if (isExcluded) return undefined
  if (isPaidTrial) return 'paid-trial'
  return trialPeriodDays && getIsInFreeTrialWindow(now) ? 'christmas-free-trial' : undefined
}

export function getChristmasCampaignBannerQuery({
  isApp,
  source,
}: {
  isApp: boolean
  source: PlusUpsellSource
}) {
  return {
    ll_medium: isApp ? 'app-banner' : 'web-banner',
    ll_source: source,
    utm_campaign: CHRISTMAS_CAMPAIGN_UTM_CAMPAIGN,
  } as const
}
