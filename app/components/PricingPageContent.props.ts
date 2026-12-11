import type { AffiliateVoiceData } from '~~/shared/types/custom-voice'

export interface PricingPagePromoPricing {
  yearly?: { price: number }
  monthly?: { price: number }
}

export interface PricingPageContentProps {
  modelValue?: SubscriptionPlan
  isProcessingSubscription?: boolean
  // Offers the Civic tier below the Plus plans (member page only — upsell
  // paywalls keep the Plus-only funnel).
  isCivicVisible?: boolean
  // Drops the yearly plan for offers that only apply to monthly (e.g. a free first month).
  isYearlyHidden?: boolean
  // Tier the page opens on, for deep links that pitch a specific tier. Defaults to Plus.
  initialTier?: LikerPlusTier
  // Heading shown when no campaign supplies one. Standalone pages pass it so the
  // page has an h1; embedded paywalls omit it and stay heading-less.
  fallbackTitle?: string
  trialPeriodDays?: number
  // Store-driven (IAP) trial overrides — see IAPTrialInfo in use-native-iap.ts.
  isPaidTrialOverride?: boolean
  trialPriceString?: string
  // Store-driven (IAP) recurring price strings — see IAPPlanPrice in use-native-iap.ts.
  monthlyPriceString?: string
  yearlyPriceString?: string
  mustCollectPaymentMethod?: boolean
  utmCampaign?: string
  utmMedium?: string
  utmSource?: string
  utmContent?: string
  coupon?: string
  affiliateVoices?: AffiliateVoiceData[]
  affiliateLikerId?: string
  prependedFeatures?: string[]
  ttsExclusiveBadgeText?: string
  yearlyBadgeText?: string
  monthlyBadgeText?: string
  promoPricing?: PricingPagePromoPricing
}
