<template>
  <UModal
    :ui="{
      title: 'text-sm laptop:text-base font-bold text-center',
      footer: 'flex flex-col-reverse laptop:flex-row items-center gap-3',
      body: 'flex flex-col items-start gap-1 laptop:gap-2 max-laptop:text-sm px-6',
    }"
    @update:open="onOpenUpdate"
  >
    <template #header>
      <span
        class="text-lg font-bold"
        v-text="$t('upsell_plus_modal_title')"
      />
      <UButton
        icon="i-material-symbols-close-rounded"
        class="cursor-pointer ml-auto -mr-2"
        variant="link"
        size="xl"
        @click="handleDismiss"
      />
    </template>
    <template #body>
      <PricingPlanBenefits
        class="self-center"
        :title="$t('upsell_plus_benefits_title')"
        :is-title-center="true"
        :is-audio-hidden="isAudioHidden"
      />

      <PricingPlanSelect
        v-model="selectedPlan"
        class="w-full mt-4 laptop:mt-6"
        :is-monthly-hidden="!shouldShowMonthlyPlan"
        :is-yearly-hidden="!shouldShowYearlyPlan"
        :is-allow-yearly-trial="isAllowYearlyTrial"
        :trial-period-days="trialPeriodDays"
        :is-paid-trial-override="isPaidTrialOverride"
        :trial-price-string="trialPriceString"
        :monthly-price-string="monthlyPriceString"
        :yearly-price-string="yearlyPriceString"
        :yearly-badge-text="yearlyBadgeText"
        :yearly-description="yearlyDescription"
        :monthly-description="monthlyDescription"
      />
    </template>
    <template #footer>
      <UButton
        :label="$t('plus_subscribe_cta_upsell_skip')"
        variant="soft"
        size="xl"
        block
        :ui="{ base: 'cursor-pointer' }"
        @click="handleSkip"
      />
      <UButton
        :label="subscribeButtonLabel"
        size="xl"
        block
        :ui="{ base: 'cursor-pointer' }"
        @click="handleSubscribe"
      />
    </template>
  </UModal>
</template>

<script setup lang="ts">
import type { UpsellPlusModalCloseReason, UpsellPlusModalProps, UpsellPlusModalSubscribeEventPayload } from './UpsellPlusModal.props'
import { DEFAULT_TRIAL_PERIOD_DAYS, PAID_TRIAL_PRICE } from '~~/shared/constants/pricing'
import { resolveIsPaidTrial } from '~~/shared/utils/pricing'

const props = withDefaults(defineProps<UpsellPlusModalProps>(), {
  isLikerPlus: false,
  likerPlusPeriod: undefined,
  isProcessingSubscription: false,
  trialPeriodDays: DEFAULT_TRIAL_PERIOD_DAYS,
  trialPrice: PAID_TRIAL_PRICE,
  isPaidTrialOverride: undefined,
  trialPriceString: undefined,
  monthlyPriceString: undefined,
  yearlyPriceString: undefined,
  yearlyBadgeText: undefined,
  mustCollectPaymentMethod: false,
  selectedPricingItemIndex: 0,
  from: undefined,
  isAudioHidden: false,
  utmCampaign: undefined,
  utmMedium: undefined,
  utmSource: undefined,
  utmContent: undefined,
})

const emit = defineEmits<{
  open: []
  close: [reason: UpsellPlusModalCloseReason]
  subscribe: [payload: UpsellPlusModalSubscribeEventPayload]
}>()

const { t: $t } = useI18n()
const route = useRoute()
const { currency, convertToDisplayCurrency } = useSubscriptionPricing()

const selectedPlan = ref<SubscriptionPlan>('yearly')

const shouldShowMonthlyPlan = computed(() => !props.isLikerPlus && !props.from)
const shouldShowYearlyPlan = computed(() => (!props.isLikerPlus || (props.likerPlusPeriod === 'month' && props.nftClassId)) && (!props.from || props.nftClassId))

const isAllowYearlyTrial = computed(() => !props.nftClassId)

const isPaidTrial = computed(() => resolveIsPaidTrial(props.trialPeriodDays, props.isPaidTrialOverride))

const canGiftBook = computed(() => !!props.bookPrice && !!props.nftClassId)
const isFreeBook = computed(() => props.bookPrice === 0)

const yearlyDescription = computed(() => {
  if (canGiftBook.value) {
    return $t('upsell_plus_plan_yearly_gift_book')
  }
  return undefined
})

const monthlyDescription = computed(() => {
  if (!isFreeBook.value) {
    return $t('upsell_plus_plan_monthly_discount_book')
  }
  return undefined
})

// A store paid intro arrives pre-formatted (currency + amount); show it verbatim
// so the displayed price equals the charged price. Stripe falls back to the
// configured trialPrice composed with the display currency.
function getPaidTrialCTALabel() {
  if (props.trialPriceString) {
    return $t('plus_subscribe_cta_trial_for_price_store', {
      days: props.trialPeriodDays,
      price: props.trialPriceString,
    })
  }
  return $t('plus_subscribe_cta_trial_for_price', {
    days: props.trialPeriodDays,
    price: convertToDisplayCurrency(props.trialPrice),
    currency: currency.value,
  })
}

const subscribeButtonLabel = computed(() => {
  if (selectedPlan.value === 'yearly') {
    if (props.nftClassId) {
      return $t('plus_subscribe_cta_yearly_gift')
    }
    if (props.trialPeriodDays && isAllowYearlyTrial.value) {
      if (isPaidTrial.value) {
        return getPaidTrialCTALabel()
      }
      return $t('plus_subscribe_cta_trial_for_free', { days: props.trialPeriodDays })
    }
    return $t('plus_subscribe_cta_yearly')
  }
  if (props.trialPeriodDays) {
    if (isPaidTrial.value) {
      return getPaidTrialCTALabel()
    }
    return $t('plus_subscribe_cta_trial_for_free', { days: props.trialPeriodDays })
  }
  return $t('plus_subscribe_cta_monthly')
})

function handleSubscribe() {
  const shouldApplyTrial = selectedPlan.value === 'monthly' || isAllowYearlyTrial.value
  emit('subscribe', {
    plan: selectedPlan.value,
    trialPeriodDays: shouldApplyTrial ? props.trialPeriodDays : undefined,
    utmCampaign: props.utmCampaign,
    utmMedium: props.utmMedium,
    utmSource: props.utmSource,
    utmContent: props.utmContent,
    nftClassId: selectedPlan.value === 'yearly' ? props.nftClassId : undefined,
    redirectRoute: {
      name: route.name,
      params: route.params,
      query: {
        ...route.query,
        edition: String(props.selectedPricingItemIndex),
        upsell: '1',
      },
      hash: route.hash,
    },
  })
  emit('close', 'subscribe')
}

function handleSkip() {
  emit('close', 'skip')
}

function handleDismiss() {
  emit('close', 'dismiss')
}

onMounted(() => {
  emit('open')
})

const onOpenUpdate = (open: boolean) => {
  if (open) {
    emit('open')
  }
  else {
    handleDismiss()
  }
}
</script>
