<template>
  <PricingPageContent
    v-model="selectedPlan"
    v-bind="iapOverrides"
    class="min-h-screen"
    :is-civic-visible="isCivicVisible"
    :is-yearly-hidden="couponOffer?.isYearlyHidden"
    :initial-tier="initialTier"
    :fallback-title="heroTitle"
    :is-processing-subscription="checkout.isProcessingSubscription.value"
    :trial-period-days="trialPeriodDays"
    :must-collect-payment-method="mustCollectPaymentMethod"
    utm-source="website"
    utm-medium="web"
    :coupon="coupon"
    :affiliate-voices="affiliateSampleVoices"
    :affiliate-liker-id="affiliateLikerId"
    :prepended-features="affiliateContent?.prependedFeatures"
    :tts-exclusive-badge-text="affiliateContent?.ttsExclusiveBadgeText"
    :yearly-badge-text="iapOverrides.yearlyBadgeText ?? affiliateContent?.yearlyBadgeText"
    :monthly-badge-text="affiliateContent?.monthlyBadgeText"
    :promo-pricing="promoPricing"
    @open="handleOpen"
    @subscribe="handleSubscribe"
  >
    <template #header-action>
      <UButton
        class="absolute laptop:fixed z-10 top-2 phone:top-4 left-2 phone:left-4 text-white cursor-pointer"
        icon="i-material-symbols-arrow-back"
        :to="localeRoute({ name: 'store' })"
        variant="ghost"
        color="neutral"
        size="md"
      />
    </template>

    <template
      v-if="affiliateLikerId"
      #affiliate-alert
    >
      <AffiliateAlert class="mb-6" />
    </template>

    <template
      v-if="!affiliateLikerId"
      #pricing-footer
    >
      <PricingPageReferrerInput
        class="mt-4"
        @applied="handleReferrerApplied"
      />
    </template>

    <template
      v-if="activeAffiliate && isAffiliateGiftRedeemable"
      #affiliate-promo
    >
      <UCard
        class="mt-4"
        variant="subtle"
        :ui="{ body: 'px-0 sm:px-0' }"
      >
        <h3
          id="affiliate-gift-picker-label"
          class="px-4 sm:px-6 text-sm font-medium text-toned mb-3"
          v-text="$t(giftBooks.length > 1
            ? 'pricing_page_affiliate_gift_select_label'
            : 'pricing_page_affiliate_gift_label')"
        />

        <div class="relative">
          <UButton
            v-if="isGiftsListScrollable && hasMoreGiftsLeft"
            class="absolute left-1 top-1/2 -translate-y-1/2 z-10 cursor-pointer rounded-full bg-default/90 shadow-md hover:bg-default"
            icon="i-material-symbols-chevron-left-rounded"
            color="neutral"
            variant="ghost"
            size="sm"
            square
            :aria-label="$t('pricing_page_affiliate_gift_scroll_prev')"
            @click="scrollGiftsList(-1)"
          />

          <div
            ref="giftsListEl"
            class="flex items-end gap-3 px-4 sm:px-6 pt-6 pb-12 scroll-px-4 sm:scroll-px-6 scrollbar-none"
            :class="isGiftsListScrollable
              ? 'overflow-x-auto snap-x'
              : 'justify-center'"
            role="radiogroup"
            aria-labelledby="affiliate-gift-picker-label"
          >
            <button
              v-for="(book, index) in giftBooks"
              :key="book.classId"
              type="button"
              role="radio"
              class="relative block shrink-0 snap-start rounded-lg transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              :class="book.classId === selectedGiftClassId
                ? 'ring-2 ring-primary scale-105'
                : 'opacity-50 hover:opacity-90'"
              :aria-checked="book.classId === selectedGiftClassId"
              :tabindex="(selectedGiftClassId ? book.classId === selectedGiftClassId : index === 0) ? 0 : -1"
              @click="selectedGiftClassId = book.classId"
            >
              <BookCover
                class="w-16 aspect-auto"
                :src="book.cover"
                :alt="book.name || `${$t('pricing_page_affiliate_gift_label')} ${index + 1}`"
                has-shadow
              />
              <span
                v-if="book.classId === selectedGiftClassId"
                class="absolute top-0 right-0 flex items-center justify-center w-5 h-5 rounded-full bg-primary text-inverted translate-x-1/2 -translate-y-1/2"
              >
                <UIcon
                  name="i-material-symbols-check-rounded"
                  class="w-3.5 h-3.5 text-theme-cyan"
                />
              </span>
            </button>
          </div>

          <UButton
            v-if="isGiftsListScrollable && hasMoreGiftsRight"
            class="absolute right-1 top-1/2 -translate-y-1/2 z-10 cursor-pointer rounded-full bg-default/90 shadow-md hover:bg-default"
            icon="i-material-symbols-chevron-right-rounded"
            color="neutral"
            variant="ghost"
            size="sm"
            square
            :aria-label="$t('pricing_page_affiliate_gift_scroll_next')"
            @click="scrollGiftsList(1)"
          />
        </div>

        <div class="-mt-3 px-4 sm:px-6 text-center">
          <p
            v-if="selectedGiftBook?.name"
            class="text-sm font-bold text-highlighted"
            v-text="selectedGiftBook.name"
          />
          <p
            v-if="affiliateVoiceNames"
            class="text-xs text-muted"
            v-text="$t('pricing_page_affiliate_voice_label', { name: affiliateVoiceNames })"
          />
        </div>
      </UCard>
    </template>

    <template
      v-if="!hasLoggedIn"
      #cta-mobile="{ subscribeButtonLabel }"
    >
      <div class="flex flex-col items-center gap-3">
        <UButton
          :label="couponOffer?.loginCtaLabelKey ? $t(couponOffer.loginCtaLabelKey) : subscribeButtonLabel"
          icon="i-material-symbols-login-rounded"
          size="xl"
          block
          :loading="accountStore.isLoggingIn"
          :ui="{ base: 'py-2 laptop:py-3 cursor-pointer', label: 'font-bold' }"
          @click="handleRegisterClick"
        />
        <!-- Mobile hides the subscribe button that normally carries the cancel
          notice, so the logged-out CTA repeats it here. -->
        <div class="flex flex-col gap-1">
          <span
            class="text-sm text-center opacity-70"
            v-text="$t('pricing_page_login_cta_description')"
          />
          <span
            class="text-xs text-center opacity-70"
            v-text="$t('pricing_page_cancel_anytime')"
          />
        </div>
      </div>
    </template>
  </PricingPageContent>
</template>

<script setup lang="ts">
import type { ResolvableArray, ResolvableLink } from '@unhead/vue'

import type { PricingPagePromoPricing } from '~/components/PricingPageContent.props'
import type { AffiliatePublicConfig } from '~~/shared/types/affiliate'
import { getAffiliatePricingPageContent, getPricingPageCampaign, getPricingPageCouponOffer } from '~/composables/use-pricing-page-campaign'
import { formatLikerIdHandle, normalizeLikerId } from '~~/shared/utils/liker-id'

import { getPlusTrialPeriod, type PlusTrialPeriodInput } from '~/utils/plus-trial'

import backdrop from '~/assets/images/paywall/bg-bookstore.jpg'

definePageMeta({ layout: false })

const route = useRoute()
const localeRoute = useLocaleRoute()
const getRouteQuery = useRouteQuery()
const { yearlyPrice, monthlyPrice, currency, isLikerPlus, isCivicMember, isExpiredLikerPlus } = useSubscription()
const { canUpgradeToCivic } = usePlusEligibility()
const checkout = useSubscriptionCheckout()
const { t: $t } = useI18n()
const config = useRuntimeConfig()
const baseURL = config.public.baseURL

const { canStartSubscribeFlow } = useNativeIAP()
const { isIAPSupported, getIAPOverrides } = useIAPPricingOverrides()
const { isApp } = useAppDetection()
const { loggedIn: hasLoggedIn } = useUserSession()
const accountStore = useAccountStore()
const { ensureLoggedIn } = useLoginGuard()
const { displayCurrency } = usePaymentCurrency()

const initialPlan: SubscriptionPlan = getRouteQuery('plan') === 'monthly' ? 'monthly' : 'yearly'
const selectedPlan = ref<SubscriptionPlan>(initialPlan)

// `?tier=civic` lets an upsell elsewhere (e.g. the account page's Civic row)
// land on the Civic view instead of the Plus box.
const initialTier: LikerPlusTier = getRouteQuery('tier') === 'civic' ? 'civic' : 'plus'

const { memberProgramData } = useMemberProgramStructuredData()

const affiliateInfo = ref<AffiliatePublicConfig | null>(null)
const activeAffiliate = computed(() =>
  affiliateInfo.value?.active ? affiliateInfo.value : null,
)
const affiliateLikerId = computed(() => {
  const from = getRouteQuery('from')
  return from ? normalizeLikerId(from) : undefined
})
const affiliateVoiceNames = computed(() => {
  const voices = activeAffiliate.value?.customVoices
  if (!voices?.length) return undefined
  return voices.map(v => v.name).join($t('text_separator_comma'))
})
const affiliateSampleVoices = computed(() => activeAffiliate.value?.customVoices ?? [])

const giftBooks = computed(() => activeAffiliate.value?.giftBooks ?? [])
const selectedGiftClassId = ref<string | undefined>(undefined)
// Default to the first book and keep the pick valid as the list changes
// (e.g. when the affiliate link / config loads asynchronously).
watch(giftBooks, (books) => {
  if (!books.some(b => b.classId === selectedGiftClassId.value)) {
    selectedGiftClassId.value = books[0]?.classId
  }
}, { immediate: true })
const selectedGiftBook = computed(() =>
  giftBooks.value.find(b => b.classId === selectedGiftClassId.value),
)

const isGiftsListScrollable = computed(() => giftBooks.value.length > 2)
const giftsListEl = useTemplateRef<HTMLElement>('giftsListEl')
const { arrivedState: giftsListArrivedState, measure: measureGiftsListScroll } = useScroll(giftsListEl)
const hasMoreGiftsLeft = computed(() => !giftsListArrivedState.left)
const hasMoreGiftsRight = computed(() => !giftsListArrivedState.right)

useResizeObserver(giftsListEl, () => measureGiftsListScroll())
watch(giftBooks, async () => {
  await nextTick()
  measureGiftsListScroll()
})

function scrollGiftsList(direction: -1 | 1) {
  const el = giftsListEl.value
  if (!el) return
  el.scrollBy({ left: el.clientWidth * 0.7 * direction, behavior: 'smooth' })
}

async function fetchAffiliateInfo() {
  if (!affiliateLikerId.value) {
    affiliateInfo.value = null
    return
  }
  try {
    affiliateInfo.value = await apiFetch<AffiliatePublicConfig>(`/affiliate/${encodeURIComponent(affiliateLikerId.value)}`)
  }
  catch { /* ignore */ }
}

watchImmediate(affiliateLikerId, () => {
  fetchAffiliateInfo()
})

const affiliateContent = computed(() => getAffiliatePricingPageContent(affiliateLikerId.value))
const campaignId = computed(() => getRouteQuery('utm_term') || getRouteQuery('utm_campaign'))

const productGroup = 'plus'
const monthlyProductId = 'plus-monthly'

const structuredData = computed(() => {
  return {
    '@context': 'https://schema.org',
    '@type': ['Product', 'MemberProgram'],
    'name': memberProgramData.value.name,
    'brand': {
      '@context': 'https://schema.org',
      '@type': 'Brand',
      'name': '3ook.com',
      'url': baseURL,
    },
    'description': memberProgramData.value.description,
    'url': canonicalURL.value,
    'image': `${baseURL}/images/og/plus.jpg`,
    'productID': productGroup,
    // MemberProgram fields
    'hasTiers': memberProgramData.value.hasTiers,
    // Product offers
    'offers': [
      {
        '@type': 'Offer',
        'price': yearlyPrice.value,
        'priceCurrency': currency.value,
        'availability': 'https://schema.org/InStock',
        'itemCondition': 'https://schema.org/NewCondition',
        'url': canonicalURL.value,
        'offeredBy': {
          '@type': 'Organization',
          'name': '3ook.com',
          'url': baseURL,
        },
        'description': $t('pricing_page_yearly'),
        'priceSpecification': {
          '@type': 'PriceSpecification',
          'price': yearlyPrice.value,
          'priceCurrency': currency.value,
          'billingIncrement': 1,
          'billingDuration': 'P1Y',
          'unitText': 'year',
        },
      },
      {
        '@type': 'Offer',
        'price': monthlyPrice.value,
        'priceCurrency': currency.value,
        'availability': 'https://schema.org/InStock',
        'itemCondition': 'https://schema.org/NewCondition',
        'url': canonicalURL.value,
        'offeredBy': {
          '@type': 'Organization',
          'name': '3ook.com',
          'url': baseURL,
        },
        'description': $t('pricing_page_monthly'),
        'priceSpecification': {
          '@type': 'PriceSpecification',
          'price': monthlyPrice.value,
          'priceCurrency': currency.value,
          'billingIncrement': 1,
          'billingDuration': 'P1M',
          'unitText': 'month',
        },
      },
    ],
  }
})

const pageTitle = computed(() => $t('pricing_page_title'))
// The h1 is a value-prop headline, not the document title — a tab label and a
// hero headline have different jobs, so they no longer share a key.
const heroTitle = computed(() => $t('pricing_page_hero_title'))
const pageDescription = computed(() => $t('pricing_page_description'))
const canonicalURL = computed(() => `${baseURL}/member`)

useHead({
  title: pageTitle.value,
  meta: [
    { name: 'description', content: pageDescription.value },
    { property: 'og:title', content: pageTitle.value },
    { property: 'og:description', content: pageDescription.value },
    { property: 'og:image', content: `${baseURL}/images/og/plus.jpg` },
    { property: 'og:url', content: canonicalURL.value },
    { property: 'og:type', content: 'product' },
    { property: 'og:price:amount', content: monthlyPrice.value },
    { property: 'og:price:currency', content: currency.value },
    { property: 'product:price:amount', content: monthlyPrice.value },
    { property: 'product:price:currency', content: currency.value },
    { property: 'product:brand', content: '3ook.com Plus' },
    { property: 'product:availability', content: 'in stock' },
    { property: 'product:condition', content: 'new' },
    { property: 'product:catalog_id', content: monthlyProductId },
    { property: 'product:retailer_item_id', content: monthlyProductId },
    { property: 'product:item_group_id', content: productGroup },
    { property: 'product:category', content: 6028 }, // Media Viewing Software
  ],
  link: computed(() => {
    const links: ResolvableArray<ResolvableLink> = [
      { rel: 'canonical', href: canonicalURL.value },
    ]
    // Preload only where the backdrop paints:
    // a campaign hero replaces it, but an affiliate outranks the campaign.
    if (campaignId.value && (affiliateContent.value || !getPricingPageCampaign(campaignId.value))) {
      links.push({
        rel: 'preload',
        as: 'image',
        href: backdrop,
        key: 'preload-paywall-bookstore-backdrop',
      })
    }
    return links
  }),
  script: [
    { type: 'application/ld+json', innerHTML: JSON.stringify(structuredData.value) },
  ],
})

const iapOverrides = computed(() => getIAPOverrides(selectedPlan.value))
const trialPeriodInput = computed<PlusTrialPeriodInput>(() => ({
  trialQuery: getRouteQuery('trial'),
  isIAPSupported: isIAPSupported.value,
  iapTrialPeriodDays: iapOverrides.value.trialPeriodDays,
  isExpiredLikerPlus: isExpiredLikerPlus.value,
  hasCoupon: !!coupon.value,
  isAffiliateGiftOnTrialDisabled:
    activeAffiliate.value?.giftOnTrial === false && !!giftBooks.value.length,
}))
const trialPeriodDays = computed(() => getPlusTrialPeriod(trialPeriodInput.value).trialPeriodDays)

const isAffiliateGiftRedeemable = computed(() => {
  // Store IAP can't carry the gift book through to the backend, so the gift
  // would silently drop after purchase. Hide the offer in-app until the IAP
  // path can attach metadata (e.g. via appAccountToken / obfuscatedAccountId).
  if (isIAPSupported.value) return false
  const info = activeAffiliate.value
  if (!info?.giftBooks?.length) return false
  if (selectedPlan.value !== 'yearly') return false
  if (info.giftOnTrial === false && trialPeriodDays.value !== 0) return false
  return true
})

const coupon = computed(() => getRouteQuery('coupon') as string | undefined)

// Store IAP can't apply a Stripe coupon, so in-app the offer would promise
// a price the purchase won't charge. isApp (not isIAPSupported) keeps the
// check SSR-stable, so the plan box doesn't hydrate-mismatch in the shell.
const couponOffer = computed(() => {
  if (isApp.value) return undefined
  return getPricingPageCouponOffer(campaignId.value, coupon.value)
})
const isCivicVisible = computed(() => !couponOffer.value?.isCivicHidden)

const promoPricing = computed<PricingPagePromoPricing | undefined>(() => {
  if (!coupon.value) return undefined
  // Checkout charges by the coupon in the URL, so its own offer outranks
  // the pricing of a referrer carried over from an earlier page.
  if (couponOffer.value?.promoPricing) return couponOffer.value.promoPricing
  const effect = affiliateContent.value?.couponEffect
  if (!effect) return undefined

  if (effect.type === 'percent') {
    const factor = 1 - effect.value / 100
    return {
      yearly: { price: Math.max(0, Math.round(yearlyPrice.value * factor)) },
      monthly: { price: Math.max(0, Math.round(monthlyPrice.value * factor)) },
    }
  }

  const off = effect.amount[displayCurrency.value]
  if (typeof off !== 'number') return undefined
  return {
    yearly: { price: Math.max(0, yearlyPrice.value - off) },
    monthly: { price: Math.max(0, monthlyPrice.value - off) },
  }
})

const mustCollectPaymentMethod = computed(() => {
  const value = getRouteQuery('collect_payment_method')
  if (value === '0') return false
  if (value === '1') return true
  return undefined
})

function handleOpen() {
  useLogEvent('view_item', {
    currency: currency.value,
    value: selectedPlan.value === 'yearly' ? yearlyPrice.value : monthlyPrice.value,
    items: [{
      id: `plus-${selectedPlan.value}`,
      name: `Plus (${selectedPlan.value})`,
      price: selectedPlan.value === 'yearly' ? yearlyPrice.value : monthlyPrice.value,
      currency: currency.value,
      quantity: 1,
    }],
  })
}

async function handleRegisterClick() {
  useLogEvent('pricing_page_register_click')
  await ensureLoggedIn()
}

// Writing `from` into the route query is the whole integration: the affiliate
// alert, gifts, voices, and both checkout paths already read the referrer from
// there, so a typed code and a clicked affiliate link converge on one code path.
async function handleReferrerApplied(likerId: string) {
  await navigateTo({
    query: { ...route.query, from: formatLikerIdHandle(likerId) },
  }, { replace: true })
}

async function handleSubscribe(payload: {
  trialPeriodDays?: number
  mustCollectPaymentMethod?: boolean
  plan: SubscriptionPlan
  tier?: LikerPlusTier
  utmCampaign?: string
  utmMedium?: string
  utmSource?: string
  utmContent?: string
}) {
  // The affiliate gift book is a Plus promo — don't attach it to Civic.
  const isCivicTier = payload.tier === 'civic'
  await checkout.startSubscription({
    ...payload,
    checkoutPlacement: 'member-page',
    coupon: coupon.value,
    // Carry the subscriber's chosen gift book; the API validates it against
    // the affiliate's gift list and resolves the (free) price index itself.
    nftClassId: !isCivicTier && isAffiliateGiftRedeemable.value
      ? selectedGiftClassId.value
      : undefined,
  })
}

// Neither logging in here nor a query-only navigation onto the offer remounts
// the page, so either would leave a Plus member on a plan box with nothing to buy.
watch([isLikerPlus, isCivicVisible], async ([isPlus, isCivicShown]) => {
  if (isPlus && !isCivicShown) {
    await navigateTo(localeRoute({ name: 'account' }))
  }
})

onMounted(async () => {
  if (!canStartSubscribeFlow.value) {
    await navigateTo(localeRoute({ name: 'store' }))
    return
  }
  // Passing 'civic' keeps Plus (non-Civic) members on the page so they can
  // see the Civic upgrade; only Civic members are redirected to the account.
  // With Civic hidden there is no upgrade to show, so Plus members leave too.
  await checkout.redirectIfSubscribed({ tier: isCivicVisible.value ? 'civic' : 'plus' })
  // A Plus member who can't upgrade to Civic here (store-billed, shared-seat,
  // trial, or a shell without Civic IAP) has no purchasable action on this page —
  // send them to the account page rather than strand them on a disabled Plus box.
  if (isLikerPlus.value && !isCivicMember.value && !canUpgradeToCivic.value) {
    await navigateTo(localeRoute({ name: 'account' }))
  }
})
</script>
