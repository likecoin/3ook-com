import { useDebounceFn } from '@vueuse/core'

interface BookListStatusOptions {
  nftClassId: Ref<string>
  // Store-facing price index of the selected edition.
  priceIndex: Ref<number>
  bookName: Ref<string>
  getLogPayload: () => Record<string, unknown>
}

// Book list (save-for-later wishlist) status and toggle for a product page.
export function useBookListStatus(options: BookListStatusOptions) {
  const {
    nftClassId,
    priceIndex,
    bookName,
    getLogPayload,
  } = options

  const { t: $t } = useI18n()
  const toast = useToast()
  const { handleError } = useErrorHandler()
  const localeRoute = useLocaleRoute()
  const { loggedIn: hasLoggedIn } = useUserSession()
  const accountStore = useAccountStore()
  const bookListStore = useBookListStore()
  const bookListCopy = useBookListCopy()

  const isInBookList = ref(false)
  const isCheckingBookList = ref(false)
  const isUpdatingBookList = ref(false)
  // The edition isInBookList describes; it lags the selected one until a check lands.
  let statusEditionKey = ''
  const getEditionKey = () => `${nftClassId.value}-${priceIndex.value}`

  async function checkBookListStatus() {
    if (!hasLoggedIn.value) {
      isInBookList.value = false
      return
    }

    if (isCheckingBookList.value) return

    isCheckingBookList.value = true
    try {
      // The edition can change mid-flight (e.g. the variant resolves after mount),
      // and the skipped re-check would leave a stale result,
      // so loop until it settles.
      while (true) {
        const checkedClassId = nftClassId.value
        const checkedPriceIndex = priceIndex.value
        const isInList = await bookListStore.checkItemExists(checkedClassId, checkedPriceIndex)
        if (checkedClassId === nftClassId.value && checkedPriceIndex === priceIndex.value) {
          isInBookList.value = isInList
          statusEditionKey = getEditionKey()
          break
        }
      }
    }
    catch (error) {
      // Silent error
      console.error(error)
    }
    finally {
      isCheckingBookList.value = false
    }
  }

  const checkBookListStatusDebounced = useDebounceFn(checkBookListStatus, 100)

  // Watch for login status and selected edition changes
  watch([hasLoggedIn, priceIndex], checkBookListStatusDebounced)

  async function handleBookListButtonClick() {
    if (!hasLoggedIn.value) {
      await accountStore.login()
      if (!hasLoggedIn.value) return
    }

    if (isUpdatingBookList.value) {
      return // Prevent multiple simultaneous calls
    }

    // A click right after an edition switch would toggle on the old edition's status.
    if (statusEditionKey !== getEditionKey()) {
      await checkBookListStatus()
      if (statusEditionKey !== getEditionKey()) return
    }

    isUpdatingBookList.value = true

    // The edition can change mid-save; the result then belongs to the old one,
    // and the watcher's own check answers for the new one.
    const targetClassId = nftClassId.value
    const targetPriceIndex = priceIndex.value
    const getIsTargetSelected = () => targetClassId === nftClassId.value && targetPriceIndex === priceIndex.value

    if (isInBookList.value) {
      // Remove from book list
      useLogEvent('remove_from_cart', getLogPayload())
      try {
        await bookListStore.removeItem(targetClassId, targetPriceIndex)
        if (getIsTargetSelected()) isInBookList.value = false
        toast.add({
          title: bookListCopy.value.removedToast,
          description: bookName.value,
          icon: bookListCopy.value.removedIcon,
          color: 'secondary',
        })
      }
      catch (error) {
        await handleError(error, {
          title: bookListCopy.value.removeErrorTitle,
          logPrefix: 'product_page_book_list_remove',
        })
      }
    }
    else {
      // The web says "add to cart" and the app "save to list",
      // but the event stays `add_to_wishlist`:
      // `add_to_cart` maps to Meta's AddToCart, reserved for checkout.
      useLogEvent('add_to_wishlist', getLogPayload())
      try {
        await bookListStore.addItem(targetClassId, targetPriceIndex)
        if (getIsTargetSelected()) isInBookList.value = true
        toast.add({
          title: bookListCopy.value.addedToast,
          description: bookName.value,
          icon: bookListCopy.value.savedIcon,
          color: 'success',
          actions: [
            {
              label: $t('book_list_added_toast_view_button_label'),
              variant: 'outline',
              onClick: () => {
                navigateTo(localeRoute({ name: 'cart' }))
              },
            },
          ],
        })
      }
      catch (error) {
        await handleError(error, {
          title: bookListCopy.value.addErrorTitle,
          logPrefix: 'product_page_book_list_add',
        })
      }
    }

    isUpdatingBookList.value = false
  }

  const handleBookListButtonClickDebounced = useDebounceFn(handleBookListButtonClick, 300)

  return {
    isInBookList,
    isCheckingBookList,
    isUpdatingBookList,
    checkBookListStatus,
    handleBookListButtonClickDebounced,
  }
}
