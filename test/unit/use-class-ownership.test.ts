import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { useClassOwnership } from '~/composables/use-class-ownership'

// Mixed case as the chain returns it, so a case-sensitive comparison fails.
const OWNER = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045'
const STRANGER = '0x3333333333333333333333333333333333333333'

const { mockUser, mockFetchNFTClassOwner } = vi.hoisted(() => ({
  mockUser: { value: undefined as { evmWallet: string } | undefined },
  mockFetchNFTClassOwner: vi.fn(),
}))

mockNuxtImport('useUserSession', () => () => ({ user: mockUser }))
mockNuxtImport('useLikeNFTClassContract', () => () => ({ fetchNFTClassOwner: mockFetchNFTClassOwner }))

function setup(listingOwnerWalletAddress = '') {
  return useClassOwnership({
    nftClassId: ref('0xabc'),
    listingOwnerWalletAddress: ref(listingOwnerWalletAddress),
  })
}

beforeEach(() => {
  mockUser.value = { evmWallet: OWNER.toLowerCase() }
  mockFetchNFTClassOwner.mockReset().mockResolvedValue(OWNER)
})

describe('useClassOwnership', () => {
  it('matches the on-chain owner whatever the address case', async () => {
    expect(await setup().checkIsClassOwner()).toBe(true)
  })

  it('refuses a wallet that only the listing calls the owner', async () => {
    mockFetchNFTClassOwner.mockResolvedValue(STRANGER)
    expect(await setup(OWNER).checkIsClassOwner()).toBe(false)
  })

  it('falls back to the listing when the chain cannot be read', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    mockFetchNFTClassOwner.mockRejectedValue(new Error('rpc down'))
    expect(await setup(OWNER).checkIsClassOwner()).toBe(true)
    expect(await setup(STRANGER).checkIsClassOwner()).toBe(false)
  })

  it('never matches a guest', async () => {
    mockUser.value = undefined
    expect(await setup().checkIsClassOwner()).toBe(false)
    expect(mockFetchNFTClassOwner).not.toHaveBeenCalled()
  })
})
