import type { Connector } from '@wagmi/core'
import { UserRejectedRequestError } from 'viem'

// WalletConnect rejects with this only when its modal closes before a session exists.
const WALLET_CONNECT_MODAL_CLOSED = 'Connection request reset'

// The class alone is too broad: Magic and wagmi's add-chain step wrap real failures in it as well.
export function getIsWalletConnectModalClosedError(error: unknown) {
  return error instanceof UserRejectedRequestError && error.details.includes(WALLET_CONNECT_MODAL_CLOSED)
}

// wagmi's signMessage reads the chain from the connector, and WalletConnect's getProvider() then switches to it;
// that throws ChainNotConfiguredError when the wallet is off our chain, so move it back before signing.
export async function ensureWalletConnectChain(connector: Connector | undefined, chainId: number) {
  if (connector?.id !== 'walletConnect' || !connector.switchChain) return
  if (await connector.getChainId() === chainId) return
  await connector.switchChain({ chainId })
}
