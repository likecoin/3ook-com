import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { useRuntimeConfig } from '#imports'
import type { FetchLikerPlusCheckoutLinkPayload } from '~/composables/use-plus-session-api'
import { IAP_PURCHASE_TIMEOUT_CODE, type IAPPurchaseResult } from '~/composables/use-native-iap'
import { toEntrySubscription, useSubscriptionCheckout } from '~/composables/use-subscription-checkout'

const {
  mockAnalyticsParams,
  mockFetchCheckoutLink,
  mockGetAnalyticsParameters,
  mockHandleError,
  mockHasLoggedIn,
  mockIsApp,
  mockIsIAPSupported,
  mockIsLikerPlus,
  mockIsPlanPeriodUpgrade,
  mockLogEvent,
  mockLogin,
  mockNavigateTo,
  mockPurchase,
  mockRefreshSessionInfo,
  mockSetSession,
  mockToastAdd,
  mockUser,
} = vi.hoisted(() => ({
  mockAnalyticsParams: { value: {} as Record<string, string | undefined> },
  mockFetchCheckoutLink: vi.fn(async (_payload: FetchLikerPlusCheckoutLinkPayload): Promise<{
    url?: string
    clientSecret?: string
    paymentId: string
    priceId?: string
  }> => ({ paymentId: '' })),
  mockGetAnalyticsParameters: vi.fn((_options?: unknown) => ({}) as Record<string, string | undefined>),
  mockHandleError: vi.fn(),
  mockHasLoggedIn: { value: true },
  mockIsApp: { value: true },
  mockIsIAPSupported: { value: true },
  mockIsLikerPlus: { value: false },
  mockIsPlanPeriodUpgrade: { value: false },
  mockLogEvent: vi.fn(),
  mockLogin: vi.fn(),
  mockNavigateTo: vi.fn(),
  mockPurchase: vi.fn(async (_options: { attributes: Record<string, string> }): Promise<IAPPurchaseResult> => (
    { status: 'success', message: '' }
  )),
  mockRefreshSessionInfo: vi.fn(),
  mockSetSession: vi.fn(),
  mockToastAdd: vi.fn(),
  mockUser: { value: { likerId: 'liker1' } },
}))

vi.mock('~/stores/plus-checkout', () => ({
  usePlusCheckoutStore: () => ({ setSession: mockSetSession }),
}))

mockNuxtImport('useSubscription', () => () => ({
  currency: { value: 'usd' },
  getTierPrice: () => 39.99,
  isLikerPlus: mockIsLikerPlus,
  isCivicMember: { value: false },
  isPlanPeriodUpgrade: () => mockIsPlanPeriodUpgrade.value,
  hasLoggedIn: mockHasLoggedIn,
  getCheckoutCurrency: () => 'usd',
}))
mockNuxtImport('usePlusSessionAPI', () => () => ({
  fetchLikerPlusCheckoutLink: mockFetchCheckoutLink,
  updateLikerPlusSubscription: vi.fn(),
}))
mockNuxtImport('useI18n', () => () => ({ t: (key: string) => key }))
mockNuxtImport('useAccountStore', () => () => ({
  refreshSessionInfo: mockRefreshSessionInfo,
  login: mockLogin,
  savePlusRedirectRoute: vi.fn(),
}))
mockNuxtImport('useUserSession', () => () => ({
  loggedIn: mockHasLoggedIn,
  user: mockUser,
}))
mockNuxtImport('useLocaleRoute', () => () => (route: unknown) => route)
mockNuxtImport('useRouteQuery', () => () => () => '')
mockNuxtImport('useToast', () => () => ({ add: mockToastAdd }))
mockNuxtImport('useBlockingModal', () => () => ({ open: vi.fn(), close: vi.fn() }))
mockNuxtImport('useAnalytics', () => () => ({
  getAnalyticsParameters: mockGetAnalyticsParameters,
}))
mockNuxtImport('useAppDetection', () => () => ({ isApp: mockIsApp }))
mockNuxtImport('useNativeIAP', () => () => ({
  isIAPSupported: mockIsIAPSupported,
  purchase: mockPurchase,
}))
mockNuxtImport('usePlusEligibility', () => () => ({ isCivicOfferable: { value: true } }))
mockNuxtImport('useErrorHandler', () => () => ({ handleError: mockHandleError }))
mockNuxtImport('useLogEvent', () => mockLogEvent)
mockNuxtImport('requestNativeStoreReview', () => () => {})
mockNuxtImport('navigateTo', () => mockNavigateTo)
mockNuxtImport('sleep', () => async () => {})

function getPurchasedAttributes() {
  return mockPurchase.mock.calls[0]![0].attributes
}

function getCheckoutRequest() {
  return mockFetchCheckoutLink.mock.calls[0]![0]
}

function getLoggedEvent(eventName: string) {
  return mockLogEvent.mock.calls.find(([name]) => name === eventName)?.[1]
}

beforeEach(() => {
  mockAnalyticsParams.value = {}
  mockGetAnalyticsParameters.mockReset().mockImplementation(() => mockAnalyticsParams.value)
  mockIsLikerPlus.value = false
  mockIsPlanPeriodUpgrade.value = false
  mockUser.value = { likerId: 'liker1' }
  mockLogEvent.mockClear()
  mockHandleError.mockClear()
  mockToastAdd.mockClear()
  mockHasLoggedIn.value = true
  mockLogin.mockReset()
  mockNavigateTo.mockReset()
  mockIsApp.value = true
  mockIsIAPSupported.value = true
  mockPurchase.mockReset().mockResolvedValue({ status: 'success', message: '' })
  mockSetSession.mockClear()
  mockFetchCheckoutLink.mockReset().mockResolvedValue({
    clientSecret: 'cs_test_1',
    paymentId: 'pay_1',
  })
  // The purchase flow polls the session until the webhook grants Plus; flip it on
  // the first refresh so the test doesn't sit through the retry backoff.
  mockRefreshSessionInfo.mockReset().mockImplementation(() => {
    mockIsLikerPlus.value = true
  })
})

describe('useSubscriptionCheckout IAP first-touch attributes', () => {
  it('carries first-touch attribution as RevenueCat subscriber attributes', async () => {
    mockAnalyticsParams.value = {
      utmSource: 'plus-modal',
      initialUtmSource: 'facebookads',
      initialUtmMedium: 'paid_Instagram_Feed',
      initialUtmCampaign: '120210000000000000',
    }
    const { startSubscription } = useSubscriptionCheckout()
    await startSubscription({ plan: 'yearly' })
    const attributes = getPurchasedAttributes()
    expect(attributes.initialUtmSource).toBe('facebookads')
    expect(attributes.initialUtmMedium).toBe('paid_Instagram_Feed')
    expect(attributes.initialUtmCampaign).toBe('120210000000000000')
  })

  it('omits first-touch rather than blanking a sticky attribute', async () => {
    mockAnalyticsParams.value = { utmSource: 'plus-modal', initialUtmSource: '' }
    const { startSubscription } = useSubscriptionCheckout()
    await startSubscription({ plan: 'yearly' })
    const attributes = getPurchasedAttributes()
    // RevenueCat attributes are sticky and cannot be retracted, so a session with
    // no first-touch must leave whatever an earlier session already recorded.
    expect('initialUtmSource' in attributes).toBe(false)
    expect('initialUtmMedium' in attributes).toBe(false)
    expect('initialUtmCampaign' in attributes).toBe(false)
    // The tombstoned attributes keep their existing clear-on-every-purchase shape.
    expect(attributes.attributionSource).toBe('')
    expect(attributes.plusGiftClassId).toBe('')
  })

  it('carries the resolved acquisition channel for RevenueCat', async () => {
    mockAnalyticsParams.value = {
      utmSource: 'plus-modal',
      mediaSource: 'apple_ads',
      campaign: '1234',
    }
    const { startSubscription } = useSubscriptionCheckout()
    await startSubscription({ plan: 'yearly' })
    const attributes = getPurchasedAttributes()
    expect(attributes.mediaSource).toBe('apple_ads')
    expect(attributes.campaign).toBe('1234')
    expect(attributes.utmSource).toBe('plus-modal')
  })

  it('resolves attribution with the entry and page defaults kept apart', async () => {
    mockAnalyticsParams.value = { utmSource: 'reader', utmMedium: 'tts-paywall', utmContent: 'likenft1abc' }
    const entry = { utmSource: 'reader', utmMedium: 'tts-paywall', utmContent: 'likenft1abc' }
    const { startSubscription } = useSubscriptionCheckout()
    await startSubscription({ plan: 'yearly', utmSource: 'website', utmMedium: 'web', entry })
    expect(mockGetAnalyticsParameters).toHaveBeenCalledWith({ utmSource: 'website', utmMedium: 'web', entry })
    expect(getPurchasedAttributes()).toMatchObject(entry)
  })

  it('omits the acquisition channel rather than blanking it', async () => {
    mockAnalyticsParams.value = { utmSource: 'plus-modal' }
    const { startSubscription } = useSubscriptionCheckout()
    await startSubscription({ plan: 'yearly' })
    const attributes = getPurchasedAttributes()
    // $mediaSource is sticky, so a purchase naming no channel must leave whatever
    // an earlier one resolved — unlike attributionSource below, it gets no tombstone.
    expect('mediaSource' in attributes).toBe(false)
    expect('campaign' in attributes).toBe(false)
  })
})

describe('useSubscriptionCheckout IAP utmContent', () => {
  it('clears a book left by an abandoned purchase when the next entry names none', async () => {
    const { startSubscription } = useSubscriptionCheckout()
    mockAnalyticsParams.value = { utmSource: 'reader', utmMedium: 'tts-paywall', utmContent: 'likenft1bbb' }
    mockPurchase.mockResolvedValueOnce({ status: 'cancelled', message: '' })
    await startSubscription({ plan: 'yearly' })
    mockAnalyticsParams.value = { utmSource: 'account-page', utmMedium: 'custom-voice' }
    await startSubscription({ plan: 'yearly' })
    expect(mockPurchase.mock.calls[0]![0].attributes.utmContent).toBe('likenft1bbb')
    expect(mockPurchase.mock.calls[1]![0].attributes.utmContent).toBe('')
  })
})

describe('useSubscriptionCheckout embedded checkout replay payload', () => {
  let stripePublishableKey: string

  beforeEach(() => {
    // The embedded variant is web-only and needs a publishable key,
    // so leave the native IAP path and give the config one.
    const { public: publicConfig } = useRuntimeConfig()
    stripePublishableKey = publicConfig.stripePublishableKey
    publicConfig.stripePublishableKey = 'pk_test'
    mockIsApp.value = false
    mockIsIAPSupported.value = false
  })

  // The config object is shared with the rest of the file, so put it back.
  afterEach(() => {
    useRuntimeConfig().public.stripePublishableKey = stripePublishableKey
  })

  it('stores the minted request verbatim so the hosted fallback can replay it', async () => {
    mockAnalyticsParams.value = {
      utmSource: 'plus-modal',
      initialUtmSource: 'facebookads',
    }
    const { startSubscription } = useSubscriptionCheckout()
    await startSubscription({
      plan: 'yearly',
      coupon: 'LAUNCH',
      trialPeriodDays: 7,
      mustCollectPaymentMethod: false,
      nftClassId: '0xgift',
      utmCampaign: '120210000000000000',
    })

    const request = getCheckoutRequest()
    expect(request.uiMode).toBe('embedded')
    // The fallback re-mints from this payload alone, so it must carry every field
    // the checkout page never sees.
    expect(mockSetSession).toHaveBeenCalledWith(expect.objectContaining({
      clientSecret: 'cs_test_1',
      paymentId: 'pay_1',
      period: 'yearly',
      tier: 'plus',
      coupon: 'LAUNCH',
      isTrial: true,
      checkoutPayload: request,
    }))
    expect(request).toMatchObject({
      period: 'yearly',
      tier: 'plus',
      coupon: 'LAUNCH',
      trialPeriodDays: 7,
      mustCollectPaymentMethod: false,
      giftNFTClassId: '0xgift',
      currency: 'usd',
      utmSource: 'plus-modal',
      initialUtmSource: 'facebookads',
      utmCampaign: '120210000000000000',
    })
  })

  it('sends the resolved attribution, not the caller values, to Stripe', async () => {
    mockAnalyticsParams.value = { utmSource: 'product-page', utmMedium: 'plus-reading-cta', utmContent: 'likenft1abc' }
    const { startSubscription } = useSubscriptionCheckout()
    await startSubscription({ plan: 'yearly', utmSource: 'website', utmMedium: 'web' })
    expect(mockGetAnalyticsParameters).toHaveBeenCalledWith({ utmSource: 'website', utmMedium: 'web', entry: undefined })
    expect(getCheckoutRequest()).toMatchObject(mockAnalyticsParams.value)
  })

  it('leaves utm_campaign unset when neither the session nor the caller has one', async () => {
    mockAnalyticsParams.value = { utmCampaign: '' }
    const { startSubscription } = useSubscriptionCheckout()
    await startSubscription({ plan: 'yearly', utmSource: 'website', utmMedium: 'web' })
    expect(getCheckoutRequest().utmCampaign).toBeUndefined()
  })

  it('falls back to hosted without a publishable key', async () => {
    useRuntimeConfig().public.stripePublishableKey = ''
    // A clientSecret alongside the url keeps uiMode the only thing that can send
    // this to the store.
    mockFetchCheckoutLink.mockResolvedValue({
      url: 'https://checkout.stripe.com/c/pay_1',
      clientSecret: 'cs_test_1',
      paymentId: 'pay_1',
    })
    const { startSubscription } = useSubscriptionCheckout()
    await startSubscription({ plan: 'yearly' })
    expect(getCheckoutRequest().uiMode).toBe('hosted')
    expect(mockSetSession).not.toHaveBeenCalled()
  })

  it('carries the Stripe price from /plus/new to begin_checkout and the success page', async () => {
    mockFetchCheckoutLink.mockResolvedValue({
      clientSecret: 'cs_test_1',
      paymentId: 'pay_1',
      priceId: 'price_yearly',
    })
    const { startSubscription } = useSubscriptionCheckout()
    await startSubscription({ plan: 'yearly' })
    expect(getLoggedEvent('begin_checkout')).toMatchObject({
      period: 'year',
      price_id: 'price_yearly',
    })
    expect(mockSetSession).toHaveBeenCalledWith(expect.objectContaining({
      priceId: 'price_yearly',
    }))
  })
})

describe('useSubscriptionCheckout checkout event period', () => {
  it.each([
    ['monthly', 'month'],
    ['yearly', 'year'],
  ] as const)('reports a %s plan as period %s', async (plan, period) => {
    const { startSubscription } = useSubscriptionCheckout()
    await startSubscription({ plan })
    expect(getLoggedEvent('add_to_cart')).toMatchObject({ period })
    expect(getLoggedEvent('begin_checkout')).toMatchObject({ period })
  })
})

describe('useSubscriptionCheckout guest login', () => {
  beforeEach(() => {
    mockHasLoggedIn.value = false
  })

  it('sends a guest who logs in as a subscriber to the account page', async () => {
    mockLogin.mockImplementation(() => {
      mockHasLoggedIn.value = true
      mockIsLikerPlus.value = true
    })
    const { startSubscription } = useSubscriptionCheckout()
    await startSubscription({ plan: 'yearly' })
    expect(mockLogEvent).toHaveBeenCalledWith('subscription_login_required')
    expect(mockNavigateTo).toHaveBeenCalledWith({ name: 'account' })
    expect(mockPurchase).not.toHaveBeenCalled()
  })

  it('stops when the guest dismisses login', async () => {
    const { startSubscription } = useSubscriptionCheckout()
    await startSubscription({ plan: 'yearly' })
    expect(mockLogin).toHaveBeenCalledWith({ title: 'login_panel_title_plus' })
    expect(mockPurchase).not.toHaveBeenCalled()
  })

  it('stops without throwing when login fails', async () => {
    mockLogin.mockRejectedValue(new Error('EMAIL_ALREADY_USED'))
    const { startSubscription } = useSubscriptionCheckout()
    await expect(startSubscription({ plan: 'yearly' })).resolves.toBeUndefined()
    expect(mockPurchase).not.toHaveBeenCalled()
  })
})

describe('useSubscriptionCheckout IAP purchase timeout', () => {
  beforeEach(() => {
    mockPurchase.mockResolvedValue({
      status: 'error',
      code: IAP_PURCHASE_TIMEOUT_CODE,
      message: 'Purchase timed out',
    })
  })

  it('reaches the success page when the session shows the purchase went through', async () => {
    const { startSubscription } = useSubscriptionCheckout()
    await startSubscription({ plan: 'yearly' })
    expect(mockNavigateTo).toHaveBeenCalledWith(expect.objectContaining({ name: 'plus-success' }))
    expect(mockToastAdd).not.toHaveBeenCalled()
    expect(mockHandleError).not.toHaveBeenCalled()
  })

  it('shows a retryable warning instead of an error when Plus never lands', async () => {
    mockRefreshSessionInfo.mockReset()
    const { startSubscription } = useSubscriptionCheckout()
    await startSubscription({ plan: 'yearly' })
    expect(mockRefreshSessionInfo).toHaveBeenCalled()
    expect(mockNavigateTo).not.toHaveBeenCalled()
    expect(mockHandleError).not.toHaveBeenCalled()
    expect(mockToastAdd).toHaveBeenCalledWith(expect.objectContaining({
      title: 'plus_checkout_iap_timeout_title',
      color: 'warning',
    }))
    expect(getLoggedEvent('subscription_checkout_error')).toEqual({ error_code: IAP_PURCHASE_TIMEOUT_CODE })
  })

  it('does not treat an existing subscription as a confirmed upgrade', async () => {
    mockIsLikerPlus.value = true
    mockIsPlanPeriodUpgrade.value = true
    const { startSubscription } = useSubscriptionCheckout()
    await startSubscription({ plan: 'yearly' })
    expect(mockNavigateTo).not.toHaveBeenCalled()
    expect(mockToastAdd).toHaveBeenCalledWith(expect.objectContaining({
      title: 'plus_checkout_iap_timeout_title',
    }))
  })

  it('does not credit a purchase to an account signed in after it started', async () => {
    mockRefreshSessionInfo.mockReset().mockImplementation(() => {
      mockUser.value = { likerId: 'liker2' }
      mockIsLikerPlus.value = true
    })
    const { startSubscription } = useSubscriptionCheckout()
    await startSubscription({ plan: 'yearly' })
    expect(mockNavigateTo).not.toHaveBeenCalled()
    expect(mockToastAdd).toHaveBeenCalledWith(expect.objectContaining({
      title: 'plus_checkout_iap_timeout_title',
    }))
  })

  it('still reports other store failures as errors', async () => {
    mockPurchase.mockResolvedValue({ status: 'error', message: 'Store unavailable' })
    const { startSubscription } = useSubscriptionCheckout()
    await startSubscription({ plan: 'yearly' })
    expect(mockRefreshSessionInfo).not.toHaveBeenCalled()
    expect(mockHandleError).toHaveBeenCalledTimes(1)
    expect(mockNavigateTo).not.toHaveBeenCalled()
  })
})

describe('toEntrySubscription', () => {
  it('moves a paywall\'s own surface into the entry and keeps the rest', () => {
    expect(toEntrySubscription({
      plan: 'yearly',
      utmSource: 'reader',
      utmMedium: 'tts-paywall',
      utmContent: 'likenft1bbb',
      utmCampaign: 'spring',
    })).toEqual({
      plan: 'yearly',
      utmCampaign: 'spring',
      entry: { utmSource: 'reader', utmMedium: 'tts-paywall', utmContent: 'likenft1bbb' },
    })
  })
})
