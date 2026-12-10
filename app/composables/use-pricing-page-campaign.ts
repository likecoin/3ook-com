import { computed, onMounted, toValue, type MaybeRefOrGetter } from 'vue'
import type { PricingPagePromoPricing } from '~/components/PricingPageContent.props'
import type { PricingCurrency } from '~/utils/pricing'

interface PricingPageCampaign {
  type: 'image' | 'video' | 'custom'
  title?: string
  description?: string
}

// Campaigns are opt-in: a hero renders only when utm_term/utm_campaign names one.
const CAMPAIGNS: Record<string, PricingPageCampaign> = {
  'blocktrend-plus': {
    type: 'custom',
  },
  'fragmentedtime': {
    type: 'video',
    title: '善用碎片時間，自我增值',
    description: '上班族必備！在午休、上班途中，甚至做運動時聽書，放鬆身心和汲取新知！',
  },
  'fragmentedtime2': {
    type: 'video',
    title: '善用碎片時間，自我增值',
    description: '上班族必備！在午休、上班途中，甚至做運動時聽書，放鬆身心和汲取新知！',
  },
  'xmas2025': {
    type: 'video',
    title: '冬日慢活\n讓閱讀變得更自在，讓你成為更有趣的人',
    description: '閱讀與聽書，隨時切換，不限手機／平板／電腦',
  },
}

export interface ResolvedPricingPageCampaign extends PricingPageCampaign {
  id: string
}

export function getPricingPageCampaign(
  campaignId: string | undefined,
): ResolvedPricingPageCampaign | undefined {
  if (!campaignId) return undefined
  const content = CAMPAIGNS[campaignId]
  if (!content) return undefined
  return { id: campaignId, ...content }
}

export interface PricingPageCouponOffer {
  couponCode: string
  isCivicHidden?: boolean
  isYearlyHidden?: boolean
  promoPricing?: PricingPagePromoPricing
  loginCtaLabelKey?: string
}

// Unlike CAMPAIGNS, an offer reshapes the plan box rather than adding a hero,
// and applies only while the URL still carries the coupon that honours it.
const COUPON_OFFERS: Record<string, PricingPageCouponOffer> = {
  // Goread e-reader bundle sticker: the GOREAD coupon waives the first month.
  'goread-reader-bundle': {
    couponCode: 'GOREAD',
    isCivicHidden: true,
    isYearlyHidden: true,
    promoPricing: { monthly: { price: 0 } },
    loginCtaLabelKey: 'pricing_page_login_cta_button_claim',
  },
}

export function getPricingPageCouponOffer(
  campaignId: string | undefined,
  coupon: string | undefined,
): PricingPageCouponOffer | undefined {
  if (!campaignId || !coupon) return undefined
  const offer = COUPON_OFFERS[campaignId]
  // Stripe promotion codes are case-insensitive.
  return offer?.couponCode === coupon.toUpperCase() ? offer : undefined
}

export type AffiliateCouponEffect =
  | { type: 'percent', value: number }
  | { type: 'flat', amount: Partial<Record<PricingCurrency, number>> }

export interface AffiliatePricingPageContent {
  prependedFeatures?: string[]
  ttsExclusiveBadgeText?: string
  yearlyBadgeText?: string
  monthlyBadgeText?: string
  couponEffect?: AffiliateCouponEffect
}

interface AffiliateDefinition {
  productionLikerId: string
  testnetLikerId?: string
  content: AffiliatePricingPageContent
}

// Liker IDs are normalized (no leading "@") — match normalizeLikerId().
// Both production and testnet IDs resolve to the same content so QA on
// sepolia uses the same treatment without an env switch.
const AFFILIATE_DEFINITIONS: AffiliateDefinition[] = [
  {
    productionLikerId: 'bsymfp',
    testnetLikerId: 'gpzauz',
    content: {
      prependedFeatures: ['獨家！啓明社長 聖修 聲線朗讀聽書'],
      ttsExclusiveBadgeText: '啓明專案獨家！',
      yearlyBadgeText: '啓明專案限定價',
      monthlyBadgeText: '啓明專案限定價',
      couponEffect: { type: 'flat', amount: { twd: 300, hkd: 75, usd: 10 } },
    },
  },
]

export function getAffiliatePricingPageContent(
  likerId: string | undefined,
): AffiliatePricingPageContent | undefined {
  if (!likerId) return undefined
  return AFFILIATE_DEFINITIONS.find(
    d => d.productionLikerId === likerId || d.testnetLikerId === likerId,
  )?.content
}

export function usePricingPageCampaign(options: {
  campaignId: MaybeRefOrGetter<string | undefined>
  affiliateLikerId?: MaybeRefOrGetter<string | undefined>
} = { campaignId: undefined }) {
  const { onLoaded } = useScriptPostHog()
  const campaignId = computed(() => toValue(options.campaignId))
  const affiliateLikerId = computed(() => toValue(options.affiliateLikerId))

  // Affiliate hit takes precedence over the campaign hero so the two
  // systems don't fight for the same slot.
  const isAffiliateActive = computed(
    () => !!getAffiliatePricingPageContent(affiliateLikerId.value),
  )

  const resolvedCampaignId = computed(() => {
    if (isAffiliateActive.value) return undefined
    return campaignId.value
  })

  const campaignContent = computed(() => getPricingPageCampaign(resolvedCampaignId.value))

  const isBlocktrendCampaign = computed(() => {
    return resolvedCampaignId.value === 'blocktrend-plus'
  })
  // Not experiment assignment — mirrors the campaign onto the flag so events
  // carry $feature/pricing-page-campaign and stay breakable down by campaign.
  const overrideFeatureFlag = () => {
    if (isAffiliateActive.value) return
    const currentCampaignId = campaignId.value
    if (!currentCampaignId) return
    onLoaded(({ posthog }) => {
      // onLoaded can fire before window.posthog is assigned (failed init or
      // init race), where @nuxt/scripts' proxy yields a stub queue fn instead
      // of the real featureFlags object — guard so the chain can't throw.
      posthog.featureFlags?.overrideFeatureFlags?.({
        'pricing-page-campaign': currentCampaignId,
      })
    })
  }

  watch(campaignId, overrideFeatureFlag)
  onMounted(overrideFeatureFlag)

  return {
    campaignContent,
    isBlocktrendCampaign,
  }
}
