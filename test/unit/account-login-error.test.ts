import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { useNuxtApp } from '#imports'
import { useAccountStore } from '~/stores/account'

const CONNECTOR = { id: 'injected', uid: 'injected' }
const WALLET_ADDRESS = '0x0000000000000000000000000000000000000001'

const {
  mockFetchUserRegisterCheck,
  mockLogEvent,
  mockOpen,
} = vi.hoisted(() => ({
  mockFetchUserRegisterCheck: vi.fn(),
  mockLogEvent: vi.fn(),
  mockOpen: vi.fn(),
}))

vi.mock('@wagmi/core', async importOriginal => ({
  ...await importOriginal<typeof import('@wagmi/core')>(),
  getConnection: () => ({ isConnected: true, address: WALLET_ADDRESS, connector: CONNECTOR }),
}))
vi.mock('@wagmi/vue', async importOriginal => ({
  ...await importOriginal<typeof import('@wagmi/vue')>(),
  useConnection: () => ({ isConnected: { value: false } }),
  useChainId: () => ({ value: 0 }),
  useConnect: () => ({ connectAsync: vi.fn(), connectors: [CONNECTOR] }),
  useDisconnect: () => ({ disconnectAsync: vi.fn(async () => {}) }),
  useSignMessage: () => ({ signMessageAsync: vi.fn() }),
}))

mockNuxtImport('useI18n', () => () => ({ t: (key: string) => key, locale: { value: 'en' } }))
mockNuxtImport('useLocaleRoute', () => () => (route: unknown) => route)
mockNuxtImport('useOverlay', () => () => ({
  create: () => ({ open: mockOpen, close: vi.fn(), patch: vi.fn() }),
}))
mockNuxtImport('useLogEvent', () => mockLogEvent)
mockNuxtImport('fetchLikerPublicInfoByWalletAddress', () => async () => undefined)
mockNuxtImport('fetchUserRegisterCheck', () => mockFetchUserRegisterCheck)

let errorSpy: ReturnType<typeof vi.spyOn>

function login() {
  return useAccountStore().login({ connectorId: CONNECTOR.id, isRetry: true })
}

beforeAll(() => {
  useNuxtApp().provide('wagmiConfig', { chains: [{ id: 1 }], connectors: [CONNECTOR] })
})

beforeEach(() => {
  mockOpen.mockReset()
  mockOpen.mockReturnValue({ result: Promise.resolve() })
  mockLogEvent.mockReset()
  mockFetchUserRegisterCheck.mockReset()
  mockFetchUserRegisterCheck.mockResolvedValue(undefined)
  errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  errorSpy.mockRestore()
})

describe('account store login errors', () => {
  it('shows the wallet refusal without reporting it', async () => {
    await login()
    expect(mockOpen).toHaveBeenCalledWith(expect.objectContaining({
      description: 'account_register_error_wallet_not_allowed',
    }))
    expect(mockLogEvent).toHaveBeenCalledWith('login_error', expect.objectContaining({ error_code: 403 }))
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('still reports any other 403', async () => {
    const error = createError({ statusCode: 403, message: 'FORBIDDEN' })
    mockFetchUserRegisterCheck.mockRejectedValue(error)
    await login()
    expect(errorSpy).toHaveBeenCalledExactlyOnceWith(error)
  })
})
