import { FetchError } from 'ofetch'

// Liker Plus subscription-management state machine for the account page.
export function usePlusManagement() {
  const { t: $t } = useI18n()
  const { user } = useUserSession()
  const { manageSubscription: manageViaIAP } = useNativeIAP()
  const accountStore = useAccountStore()
  const localeRoute = useLocaleRoute()
  const localePath = useLocalePath()
  const config = useRuntimeConfig()
  const { handleError } = useErrorHandler()
  const toast = useToast()
  const plusSessionAPI = usePlusSessionAPI()
  const { isCivicMember } = useSubscription()
  const eligibility = usePlusEligibility()
  const { likerPlusManageMode } = eligibility

  const isPaymentPastDue = computed(() =>
    !!user.value?.isExpiredLikerPlus && user.value?.likerPlusSubscriptionStatus === 'past_due',
  )

  const subscriptionStateLabel = computed(() => {
    if (!user.value) return undefined
    if (user.value.isLikerPlus) {
      // TODO: Support Trial
      if (isCivicMember.value) {
        return $t('account_page_subscription_civic')
      }
      // Plus granted via a Civic subscriber's shared member seat, not self-paid.
      if (user.value.likerPlusProvider === 'shared') {
        return $t('account_page_subscription_plus_shared')
      }
      return $t('account_page_subscription_plus')
    }
    if (user.value.isExpiredLikerPlus) {
      if (isPaymentPastDue.value) {
        return $t('account_page_subscription_past_due')
      }
      return $t('account_page_subscription_expired')
    }
    return $t('account_page_subscription_free')
  })

  const likerPlusButtonLabel = computed(() => {
    if (likerPlusManageMode.value === 'browser') return $t('account_page_manage_in_browser')
    if (user.value?.isLikerPlus) return $t('account_page_manage_subscription')
    if (isPaymentPastDue.value) return $t('account_page_update_payment')
    return $t('account_page_renew_subscription')
  })

  const isOpeningBillingPortal = ref(false)
  const isManagingSubscription = ref(false)

  async function handleLikerPlusButtonClick() {
    useLogEvent('account_liker_plus_button_click')

    // A fully expired subscriber (neither active nor past_due) must re-subscribe,
    // not manage — on Play, showManageSubscriptions() errors when nothing is
    // active (surfaced as "開啟訂閱管理時發生錯誤"). past_due is excluded: it still
    // opens the store sheet / billing portal below to fix payment.
    if (!user.value?.isLikerPlus && !isPaymentPastDue.value) {
      await navigateTo(localeRoute({ name: 'member' }))
      return
    }

    // Store-owned subscription: open the native App Store / Play sheet. Only
    // refresh the session on success (a plan change reflects via webhook), and
    // surface failures the way the billing-portal path below does.
    if (likerPlusManageMode.value === 'native-store') {
      if (isManagingSubscription.value) return
      isManagingSubscription.value = true
      try {
        const result = await manageViaIAP()
        if (result.status === 'error') {
          // Use a recognized handler so only the localized copy shows, not the
          // raw native/English message (same pattern as restore purchases).
          await handleError(new Error('MANAGE_SUBSCRIPTION_FAILED'), {
            customHandlerMap: {
              MANAGE_SUBSCRIPTION_FAILED: { description: $t('error_manage_subscription_failed') },
            },
          })
          return
        }
        try {
          await accountStore.refreshSessionInfo()
        }
        catch (error) {
          // Best-effort sync after the native sheet closes; the management action
          // itself already succeeded, so a failed refresh is non-fatal (matches
          // the account page's other post-action refresh paths).
          console.error('Failed to refresh session info after managing subscription:', error)
        }
      }
      finally {
        isManagingSubscription.value = false
      }
      return
    }

    if (likerPlusManageMode.value === 'browser') {
      openNativeExternalURL(`${config.public.baseURL}${localePath({ name: 'account' })}`)
      return
    }

    // Reaching here implies an active or past_due subscriber (the renew guard
    // above returns for everyone else), so this opens the Stripe billing portal.
    if (isOpeningBillingPortal.value) return
    try {
      isOpeningBillingPortal.value = true
      const { url } = await plusSessionAPI.fetchLikerPlusBillingPortalLink()
      // NOTE: Not using _blank here as some browsers block popups
      await navigateTo(url, { external: true })
    }
    catch (error) {
      isOpeningBillingPortal.value = false
      await handleError(error, {
        title: $t('error_billing_portal_failed'),
      })
    }
  }

  async function retryLikerPlusPayment() {
    try {
      await plusSessionAPI.retryLikerPlusPayment()
    }
    catch (error) {
      const statusCode = getErrorStatusCode(error)
      if (statusCode === 402) {
        toast.add({
          title: $t('account_page_payment_retry_failed_title'),
          description: getErrorMessage(error) === 'PAYMENT_AUTHENTICATION_REQUIRED'
            ? $t('account_page_payment_retry_authentication_description')
            : $t('account_page_payment_retry_declined_description'),
          color: 'error',
        })
        return
      }
      // 404 means no invoice is left to pay, e.g. it was just settled on Stripe's page,
      // so only the session needs to catch up.
      if (statusCode !== 404) {
        // Sentry captures console.error; a dropped connection is not a bug.
        const log = error instanceof FetchError && !statusCode ? console.warn : console.error
        log('Failed to retry past_due payment after billing portal:', error)
        // The charge may still have gone through, so don't call it failed.
        toast.add({
          title: $t('account_page_payment_retry_unconfirmed_title'),
          description: $t('subscription_success_refresh_error_description'),
          color: 'error',
        })
        return
      }
    }
    try {
      await accountStore.refreshSessionInfo()
    }
    catch (error) {
      console.error('Failed to refresh session info after retrying payment:', error)
    }
  }

  return {
    // Re-exported so the account page reads plan state and management from one
    // composable; other surfaces call usePlusEligibility() directly.
    ...eligibility,
    isPaymentPastDue,
    subscriptionStateLabel,
    likerPlusButtonLabel,
    isOpeningBillingPortal,
    isManagingSubscription,
    handleLikerPlusButtonClick,
    retryLikerPlusPayment,
  }
}
