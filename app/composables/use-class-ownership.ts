export function useClassOwnership({ nftClassId, listingOwnerWalletAddress }: {
  nftClassId: Ref<string>
  listingOwnerWalletAddress: Ref<string>
}) {
  const { user } = useUserSession()
  const likeNFTClassContract = useLikeNFTClassContract()

  const userWalletAddress = computed(() => checksumEVMAddress(user.value?.evmWallet))

  // A listing can lag behind an ownership transfer, so it only stands in for the chain.
  const isListingOwner = computed(() => (
    !!userWalletAddress.value
    && checksumEVMAddress(listingOwnerWalletAddress.value) === userWalletAddress.value
  ))

  // Asks the chain, as ebook-cors does.
  async function checkIsClassOwner() {
    if (!userWalletAddress.value) return false
    if (!navigator.onLine) return isListingOwner.value
    try {
      const owner = await likeNFTClassContract.fetchNFTClassOwner(nftClassId.value)
      return checksumEVMAddress(owner) === userWalletAddress.value
    }
    catch (error) {
      console.warn(`Failed to fetch class owner of ${nftClassId.value}:`, error)
      return isListingOwner.value
    }
  }

  return { checkIsClassOwner }
}
