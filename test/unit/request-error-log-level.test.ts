import { FetchError } from 'ofetch'
import { HttpRequestError } from 'viem'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { useAffiliateConfig } from '~/composables/use-affiliate-config'
import { useStripeConnectManagement } from '~/composables/use-stripe-connect-management'
import { useUserBookOwnership } from '~/composables/use-user-book-ownership'

const { mockFetch, mockFetchStatus, mockRefreshStatus, mockFetchNFT } = vi.hoisted(() => ({
  mockFetch: vi.fn(),
  mockFetchStatus: vi.fn(),
  mockRefreshStatus: vi.fn(),
  mockFetchNFT: vi.fn(),
}))

// Nuxt compiles $fetch into an import of this module, so stubbing the global has no effect.
vi.mock('#build/fetch.mjs', () => ({ $fetch: Object.assign(mockFetch, { create: () => mockFetch }) }))
mockNuxtImport('useI18n', () => () => ({ t: (key: string) => key }))
mockNuxtImport('useUserSession', () => () => ({
  loggedIn: ref(true),
  user: ref({ evmWallet: '0x1' }),
}))
mockNuxtImport('useAppDetection', () => () => ({ isApp: ref(false) }))
mockNuxtImport('useErrorHandler', () => () => ({ handleError: vi.fn() }))
mockNuxtImport('useStripeConnectSessionAPI', () => () => ({
  fetchStripeConnectStatus: mockFetchStatus,
  refreshStripeConnectStatus: mockRefreshStatus,
}))
mockNuxtImport('useBookshelfStore', () => () => ({
  getTokenIdsByNFTClassId: () => [],
  fetchNFTByNFTClassIdAndOwnerWalletAddressThroughContract: mockFetchNFT,
}))

const noResponseError = new FetchError('[GET] "/x": <no response> Failed to fetch')
const serverError = Object.assign(new FetchError('[GET] "/x": 500'), { statusCode: 500 })

let errorSpy: ReturnType<typeof vi.spyOn>
let warnSpy: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
  mockFetch.mockReset()
  mockFetchStatus.mockReset()
  mockRefreshStatus.mockReset()
  mockFetchNFT.mockReset()
})

describe('useAffiliateConfig', () => {
  it('warns without a response and errors with one, settling on null either way', async () => {
    mockFetch.mockRejectedValueOnce(noResponseError).mockRejectedValueOnce(serverError)

    const { settledConfig, fetchConfig } = useAffiliateConfig('@tester')
    await vi.waitFor(() => expect(settledConfig.value).toBeNull())
    expect(warnSpy).toHaveBeenCalledWith('[AffiliateConfig] Failed to fetch:', noResponseError)
    expect(errorSpy).not.toHaveBeenCalled()

    await fetchConfig()
    expect(settledConfig.value).toBeNull()
    expect(errorSpy).toHaveBeenCalledWith('[AffiliateConfig] Failed to fetch:', serverError)
  })
})

describe('useStripeConnectManagement', () => {
  it('still loads the status after a refresh that got no response', async () => {
    mockRefreshStatus.mockRejectedValue(noResponseError)
    mockFetchStatus.mockRejectedValue(serverError)
    await useStripeConnectManagement().refreshStripeConnectStatus()
    expect(warnSpy).toHaveBeenCalledWith('Failed to refresh Stripe Connect status:', noResponseError)
    expect(errorSpy).toHaveBeenCalledWith('Failed to fetch Stripe Connect status:', serverError)
  })

  it('warns when the status request got no response', async () => {
    mockFetchStatus.mockRejectedValue(noResponseError)
    await useStripeConnectManagement().loadStripeConnectStatus()
    expect(warnSpy).toHaveBeenCalledWith('Failed to fetch Stripe Connect status:', noResponseError)
    expect(errorSpy).not.toHaveBeenCalled()
  })
})

describe('useUserBookOwnership', () => {
  it('warns when the RPC request got no response and reports no ownership', async () => {
    const error = new HttpRequestError({ cause: new TypeError('Load failed'), url: 'https://rpc.example' })
    mockFetchNFT.mockRejectedValue(error)
    const { checkOwnership, hasChecked } = useUserBookOwnership('0x2')
    await expect(checkOwnership()).resolves.toBe(false)
    expect(hasChecked.value).toBe(true)
    expect(warnSpy).toHaveBeenCalledWith('Failed to check user\'s book ownership:', error)
    expect(errorSpy).not.toHaveBeenCalled()
  })
})
