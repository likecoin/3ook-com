import { FetchError } from 'ofetch'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { usePlusManagement } from '~/composables/use-plus-management'

const { mockRetry, mockRefreshSessionInfo, mockAddToast } = vi.hoisted(() => ({
  mockRetry: vi.fn(),
  mockRefreshSessionInfo: vi.fn(),
  mockAddToast: vi.fn(),
}))

mockNuxtImport('useI18n', () => () => ({ t: (key: string) => key }))
mockNuxtImport('useLocaleRoute', () => () => vi.fn())
mockNuxtImport('useLocalePath', () => () => vi.fn())
mockNuxtImport('useUserSession', () => () => ({ user: ref(null) }))
mockNuxtImport('useNativeIAP', () => () => ({ manageSubscription: vi.fn() }))
mockNuxtImport('useAccountStore', () => () => ({ refreshSessionInfo: mockRefreshSessionInfo }))
mockNuxtImport('useErrorHandler', () => () => ({ handleError: vi.fn() }))
mockNuxtImport('useToast', () => () => ({ add: mockAddToast }))
mockNuxtImport('useSubscription', () => () => ({ isCivicMember: ref(false) }))
mockNuxtImport('usePlusEligibility', () => () => ({ likerPlusManageMode: ref('stripe') }))
mockNuxtImport('usePlusSessionAPI', () => () => ({ retryLikerPlusPayment: mockRetry }))

function createResponseError(statusCode: number, data: string) {
  return Object.assign(new FetchError(`[POST] "/plus/retry": ${statusCode}`), { statusCode, data })
}

describe('retryLikerPlusPayment', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>
  let warnSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    mockRetry.mockReset().mockResolvedValue('OK')
    mockRefreshSessionInfo.mockReset().mockResolvedValue(undefined)
    mockAddToast.mockReset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it.each([
    ['payment succeeds', undefined],
    ['no open invoice is left', createResponseError(404, 'No open invoice found for this subscription.')],
  ])('refreshes the session quietly when %s', async (_, error) => {
    if (error) mockRetry.mockRejectedValue(error)
    await usePlusManagement().retryLikerPlusPayment()
    expect(mockRefreshSessionInfo).toHaveBeenCalledOnce()
    expect(mockAddToast).not.toHaveBeenCalled()
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it.each([
    ['PAYMENT_DECLINED', 'account_page_payment_retry_declined_description'],
    ['PAYMENT_AUTHENTICATION_REQUIRED', 'account_page_payment_retry_authentication_description'],
  ])('explains %s without reporting it', async (code, description) => {
    mockRetry.mockRejectedValue(createResponseError(402, code))
    await usePlusManagement().retryLikerPlusPayment()
    expect(mockAddToast).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      title: 'account_page_payment_retry_failed_title',
      description,
    }))
    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
  })

  it.each([
    { name: 'reports a 500 response', error: createResponseError(500, 'Internal Server Error'), isReported: true },
    { name: 'only warns without a response', error: new FetchError('[POST] "/plus/retry": <no response> Failed to fetch'), isReported: false },
  ])('$name and says the payment is unconfirmed', async ({ error, isReported }) => {
    mockRetry.mockRejectedValue(error)
    await usePlusManagement().retryLikerPlusPayment()
    expect(isReported ? errorSpy : warnSpy).toHaveBeenCalledWith(expect.any(String), error)
    expect(isReported ? warnSpy : errorSpy).not.toHaveBeenCalled()
    expect(mockAddToast).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      title: 'account_page_payment_retry_unconfirmed_title',
    }))
  })

  it('does not call a paid invoice failed when the session refresh fails', async () => {
    const error = new Error('refresh failed')
    mockRefreshSessionInfo.mockRejectedValue(error)
    await usePlusManagement().retryLikerPlusPayment()
    expect(errorSpy).toHaveBeenCalledWith(expect.any(String), error)
    expect(mockAddToast).not.toHaveBeenCalled()
  })
})
