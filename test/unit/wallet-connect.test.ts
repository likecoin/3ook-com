import type { Connector } from '@wagmi/core'
import { UserRejectedRequestError } from 'viem'
import { describe, expect, it, vi } from 'vitest'
import { ensureWalletConnectChain, getIsWalletConnectModalClosedError } from '~/utils/wallet-connect'

const BASE_CHAIN_ID = 8453

function createConnector(id: string, currentChainId: number) {
  return {
    id,
    getChainId: vi.fn().mockResolvedValue(currentChainId),
    switchChain: vi.fn().mockResolvedValue({ id: BASE_CHAIN_ID }),
  } as unknown as Connector & { switchChain: ReturnType<typeof vi.fn> }
}

describe('ensureWalletConnectChain', () => {
  it('switches a WalletConnect session on another chain to the configured chain', async () => {
    const connector = createConnector('walletConnect', 1)
    await ensureWalletConnectChain(connector, BASE_CHAIN_ID)
    expect(connector.switchChain).toHaveBeenCalledWith({ chainId: BASE_CHAIN_ID })
  })

  it('leaves a WalletConnect session already on the configured chain alone', async () => {
    const connector = createConnector('walletConnect', BASE_CHAIN_ID)
    await ensureWalletConnectChain(connector, BASE_CHAIN_ID)
    expect(connector.switchChain).not.toHaveBeenCalled()
  })

  it('does not prompt other connectors, which can sign on any chain', async () => {
    const connector = createConnector('injected', 1)
    await ensureWalletConnectChain(connector, BASE_CHAIN_ID)
    expect(connector.switchChain).not.toHaveBeenCalled()
  })

  it('ignores a missing connector', async () => {
    await expect(ensureWalletConnectChain(undefined, BASE_CHAIN_ID)).resolves.toBeUndefined()
  })

  it('propagates a rejected switch so the login flow can handle it', async () => {
    const connector = createConnector('walletConnect', 1)
    connector.switchChain.mockRejectedValue(new Error('User rejected the request.'))
    await expect(ensureWalletConnectChain(connector, BASE_CHAIN_ID)).rejects.toThrow('User rejected')
  })
})

describe('getIsWalletConnectModalClosedError', () => {
  it('matches the rejection raised by closing the modal', () => {
    const cause = new Error('Connection request reset. Please try again.')
    expect(getIsWalletConnectModalClosedError(new UserRejectedRequestError(cause))).toBe(true)
  })

  it.each([
    ['another failure wrapped as a user rejection', new UserRejectedRequestError(new Error('Failed to add chain'))],
    ['an unwrapped connection failure', new Error('Connection request reset')],
    ['a missing error', undefined],
  ])('keeps %s', (_, error) => {
    expect(getIsWalletConnectModalClosedError(error)).toBe(false)
  })
})
