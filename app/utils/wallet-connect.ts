import type { Connector } from '@wagmi/core'

// wagmi's signMessage reads the chain from the connector, and WalletConnect's getProvider() then switches to it;
// that throws ChainNotConfiguredError when the wallet is off our chain, so move it back before signing.
export async function ensureWalletConnectChain(connector: Connector | undefined, chainId: number) {
  if (connector?.id !== 'walletConnect' || !connector.switchChain) return
  if (await connector.getChainId() === chainId) return
  await connector.switchChain({ chainId })
}
