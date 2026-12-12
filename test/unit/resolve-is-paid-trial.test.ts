import { afterEach, describe, expect, it, vi } from 'vitest'
import { FREE_TRIAL_FROM, FREE_TRIAL_UNTIL } from '~~/shared/constants/pricing'
import { resolveIsPaidTrial } from '~~/shared/utils/pricing'

const FREE_TRIAL_START = Date.parse(FREE_TRIAL_FROM)
const FREE_TRIAL_END = Date.parse(FREE_TRIAL_UNTIL)
const DAY = 24 * 60 * 60 * 1000

describe('resolveIsPaidTrial', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('charges for a 7-day trial before the free window opens', () => {
    vi.useFakeTimers({ now: FREE_TRIAL_START - 1 })
    expect(resolveIsPaidTrial(7)).toBe(true)
  })

  it('treats a 7-day trial as free from the moment the window opens', () => {
    vi.useFakeTimers({ now: FREE_TRIAL_START })
    expect(resolveIsPaidTrial(7)).toBe(false)
  })

  it('treats a 7-day trial as free until the cutoff', () => {
    vi.useFakeTimers({ now: FREE_TRIAL_END - 1 })
    expect(resolveIsPaidTrial(7)).toBe(false)
    expect(resolveIsPaidTrial(14)).toBe(false)
  })

  it('charges for a 7-day trial from the cutoff onwards', () => {
    vi.useFakeTimers({ now: FREE_TRIAL_END })
    expect(resolveIsPaidTrial(7)).toBe(true)
    vi.setSystemTime(FREE_TRIAL_END + 14 * DAY)
    expect(resolveIsPaidTrial(7)).toBe(true)
  })

  it('lets the store override win inside and outside the free window', () => {
    for (const now of [FREE_TRIAL_START - 1, FREE_TRIAL_END - 1, FREE_TRIAL_END]) {
      vi.useFakeTimers({ now })
      expect(resolveIsPaidTrial(7, true)).toBe(true)
      expect(resolveIsPaidTrial(7, false)).toBe(false)
      expect(resolveIsPaidTrial(3, true)).toBe(true)
    }
  })

  it('never charges for a missing or zero-day trial', () => {
    vi.useFakeTimers({ now: FREE_TRIAL_END })
    expect(resolveIsPaidTrial(0)).toBe(false)
    expect(resolveIsPaidTrial(undefined)).toBe(false)
    expect(resolveIsPaidTrial(3)).toBe(false)
  })
})
