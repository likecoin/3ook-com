import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import type { Config } from '@wagmi/core'
import { UserRejectedRequestError } from 'viem'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAccountStore } from '~/stores/account'

const { mockConnectAsync } = vi.hoisted(() => ({ mockConnectAsync: vi.fn() }))

vi.mock('@wagmi/vue', async importOriginal => ({
  ...await importOriginal<typeof import('@wagmi/vue')>(),
  useChainId: () => ref(8453),
  useConnection: () => ({ isConnected: ref(false) }),
  useConnect: () => ({ connectAsync: mockConnectAsync, connectors: [] }),
  useDisconnect: () => ({ disconnectAsync: vi.fn() }),
  useSignMessage: () => ({ signMessageAsync: vi.fn() }),
}))

mockNuxtImport('useI18n', () => () => ({ t: (key: string) => key, locale: ref('en') }))
mockNuxtImport('useUserSession', () => () => ({
  loggedIn: ref(true),
  user: ref({ evmWallet: '0x0000000000000000000000000000000000000001', loginMethod: 'walletConnect' }),
  session: ref({}),
  fetch: vi.fn(),
  clear: vi.fn(),
}))

beforeEach(() => {
  mockConnectAsync.mockReset()
  useNuxtApp().$wagmiConfig = {
    chains: [{ id: 8453 }],
    connectors: [{ id: 'walletConnect', uid: 'walletConnect' }],
    state: { connections: new Map(), current: null, status: 'disconnected' },
  } as unknown as Config
})

describe('restoreConnection', () => {
  it('resolves to false when the user closes the WalletConnect modal', async () => {
    mockConnectAsync.mockRejectedValue(
      new UserRejectedRequestError(new Error('Connection request reset. Please try again.')),
    )
    await expect(useAccountStore().restoreConnection()).resolves.toBe(false)
  })

  it('still throws a real connection failure', async () => {
    const error = new Error('WebSocket connection failed')
    mockConnectAsync.mockRejectedValue(error)
    await expect(useAccountStore().restoreConnection()).rejects.toBe(error)
  })
})
