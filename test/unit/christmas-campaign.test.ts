import { describe, expect, it } from 'vitest'
import { getChristmasCampaignBannerQuery, getChristmasCampaignBannerState, getIsChristmasCampaignSlotReserved, getIsIntroBannerSuppressed } from '~/utils/christmas-campaign'
import { FREE_TRIAL_FROM, FREE_TRIAL_UNTIL } from '~~/shared/constants/pricing'

const START = Date.parse(FREE_TRIAL_FROM)
const END = Date.parse(FREE_TRIAL_UNTIL)
const NON_MEMBER = { canStartSubscribeFlow: true, isPlus: false, isExpiredLikerPlus: false }

describe('getChristmasCampaignBannerState', () => {
  it('runs from 2026-12-01 to 2027-01-01, Hong Kong time', () => {
    expect(START).toBe(Date.UTC(2026, 10, 30, 16))
    expect(END).toBe(Date.UTC(2026, 11, 31, 16))
  })

  it('hides the banner before the window opens', () => {
    expect(getChristmasCampaignBannerState({ ...NON_MEMBER, now: START - 1 })).toBe('hidden')
  })

  it('shows the banner from the moment the window opens until just before it closes', () => {
    expect(getChristmasCampaignBannerState({ ...NON_MEMBER, now: START })).toBe('shown')
    expect(getChristmasCampaignBannerState({ ...NON_MEMBER, now: END - 1 })).toBe('shown')
  })

  it('hides the banner from the cutoff onwards', () => {
    expect(getChristmasCampaignBannerState({ ...NON_MEMBER, now: END })).toBe('hidden')
  })

  it('hides the banner from Plus members and lapsed members inside the window', () => {
    expect(getChristmasCampaignBannerState({ ...NON_MEMBER, isPlus: true, now: START })).toBe('hidden')
    expect(getChristmasCampaignBannerState({ ...NON_MEMBER, isExpiredLikerPlus: true, now: START })).toBe('hidden')
  })

  it('hides the banner where /member cannot start a subscription, such as an app shell without IAP', () => {
    expect(getChristmasCampaignBannerState({ ...NON_MEMBER, canStartSubscribeFlow: false, now: START })).toBe('hidden')
  })

  it('waits on the referring affiliate before deciding', () => {
    expect(getChristmasCampaignBannerState({ ...NON_MEMBER, isAffiliateConfigLoading: true, now: START })).toBe('pending')
  })

  it('stays hidden while an affiliate loads if anything else already rules it out', () => {
    expect(getChristmasCampaignBannerState({ ...NON_MEMBER, isAffiliateConfigLoading: true, now: END })).toBe('hidden')
    expect(getChristmasCampaignBannerState({ ...NON_MEMBER, isPlus: true, isAffiliateConfigLoading: true, now: START })).toBe('hidden')
  })

  it('hides the banner when the referring affiliate withholds the trial', () => {
    expect(getChristmasCampaignBannerState({ ...NON_MEMBER, isAffiliateGiftOnTrialDisabled: true, now: START })).toBe('hidden')
  })
})

describe('getIsIntroBannerSuppressed', () => {
  it('holds the intro banners back while the campaign banner shows or is still deciding', () => {
    expect(getIsIntroBannerSuppressed('shown')).toBe(true)
    expect(getIsIntroBannerSuppressed('pending')).toBe(true)
  })

  it('leaves the intro banners as they were when the campaign banner is out', () => {
    expect(getIsIntroBannerSuppressed('hidden')).toBe(false)
  })
})

describe('getIsChristmasCampaignSlotReserved', () => {
  const PLACED = { isMounted: false, isPlaceable: true, hasServerHint: true, hasAffiliateFrom: false }

  it('holds the slot before mount only where the server expects the banner', () => {
    expect(getIsChristmasCampaignSlotReserved(PLACED)).toBe(true)
    expect(getIsChristmasCampaignSlotReserved({ ...PLACED, hasServerHint: false })).toBe(false)
    expect(getIsChristmasCampaignSlotReserved({ ...PLACED, isPlaceable: false })).toBe(false)
  })

  it('holds no slot where a referring affiliate may still rule the banner out', () => {
    expect(getIsChristmasCampaignSlotReserved({ ...PLACED, hasAffiliateFrom: true })).toBe(false)
  })

  it('releases the slot once mounted, when the banner itself decides', () => {
    expect(getIsChristmasCampaignSlotReserved({ ...PLACED, isMounted: true })).toBe(false)
  })
})

describe('getChristmasCampaignBannerQuery', () => {
  it('tags the web banner with its page and campaign', () => {
    expect(getChristmasCampaignBannerQuery({ isApp: false, source: 'store' })).toEqual({
      ll_medium: 'web-banner',
      ll_source: 'store',
      utm_campaign: 'christmas-2026',
    })
  })

  it('tells the in-app banner apart from the web one', () => {
    expect(getChristmasCampaignBannerQuery({ isApp: true, source: 'library' })).toEqual({
      ll_medium: 'app-banner',
      ll_source: 'library',
      utm_campaign: 'christmas-2026',
    })
  })
})
