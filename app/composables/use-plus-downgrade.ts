import { getSubscriptionPlanFromStatus } from '~~/shared/utils/subscription'

// Civic -> Plus tier change for the account page. Deliberately not routed through
// useSubscriptionCheckout: that path emits begin_checkout/subscribe, and logging a
// churn event as an acquisition would corrupt the ad-optimized conversion feed.
export function usePlusDowngrade() {
  const { t: $t } = useI18n()
  const accountStore = useAccountStore()
  const toast = useToast()
  const { handleError } = useErrorHandler()
  const plusSessionAPI = usePlusSessionAPI()
  const { likerPlusPeriod } = useSubscription()

  const isDowngrading = ref(false)

  async function handleDowngrade() {
    if (isDowngrading.value) return false

    const period = getSubscriptionPlanFromStatus(likerPlusPeriod.value)
    if (!period) return false

    try {
      isDowngrading.value = true
      await plusSessionAPI.updateLikerPlusSubscription({ period, tier: 'plus' })
      useLogEvent('plus_downgrade_confirmed', { period })
      // Only likerPlus.pendingTier moves now — the tier itself flips when the
      // renewal invoice lands — so one refresh is enough; there is nothing to poll.
      // Best-effort: the switch already succeeded, so a failed refresh is non-fatal.
      try {
        await accountStore.refreshSessionInfo()
      }
      catch (error) {
        console.error('Failed to refresh session info after downgrade:', error)
      }
      toast.add({
        title: $t('plus_downgrade_success_toast_title'),
        description: $t('plus_downgrade_success_toast_description'),
        color: 'success',
      })
      return true
    }
    catch (error) {
      useLogEvent('plus_downgrade_error', { error_message: getErrorMessage(error) })
      await handleError(error, { title: $t('plus_downgrade_error') })
      return false
    }
    finally {
      isDowngrading.value = false
    }
  }

  return {
    isDowngrading,
    handleDowngrade,
  }
}
