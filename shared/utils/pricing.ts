import { FREE_TRIAL_FROM, FREE_TRIAL_UNTIL, PAID_TRIAL_PERIOD_DAYS_THRESHOLD } from '~~/shared/constants/pricing'

const FREE_TRIAL_START_AT = Date.parse(FREE_TRIAL_FROM)
const FREE_TRIAL_END_AT = Date.parse(FREE_TRIAL_UNTIL)

// Whether the trial is a paid intro vs a free trial. `isPaidTrialOverride` (set
// for store IAP offers) wins over the day-count heuristic, because a store free
// trial can be >= the threshold and would otherwise be misread as the paid trial.
export function resolveIsPaidTrial(trialPeriodDays?: number, isPaidTrialOverride?: boolean): boolean {
  if (isPaidTrialOverride !== undefined) return isPaidTrialOverride
  const now = Date.now()
  if (now >= FREE_TRIAL_START_AT && now < FREE_TRIAL_END_AT) return false
  return !!trialPeriodDays && trialPeriodDays >= PAID_TRIAL_PERIOD_DAYS_THRESHOLD
}
