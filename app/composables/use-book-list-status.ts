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
  const { loggedIn: hasLoggedIn, user } = useUserSession()
  const accountStore = useAccountStore()
  const bookListStore = useBookListStore()
  const bookListCopy = useBookListCopy()

  const isInBookList = ref(false)
  const isCheckingBookList = ref(false)
  const isUpdatingBookList = ref(false)
  // The account and edition isInBookList describes;
  // it lags the current ones until a check lands.
  let statusEditionKey = ''
  // Bumped by every toggle, so a check answered before it is not taken as current.
  let listRevision = 0
  const getSessionWallet = () => user.value?.evmWallet
  const getEditionKey = () => `${getSessionWallet()}-${nftClassId.value}-${priceIndex.value}`

  async function checkBookListStatus() {
    if (!hasLoggedIn.value) {
      isInBookList.value = false
      statusEditionKey = ''
      return
    }

    if (isCheckingBookList.value) return

    isCheckingBookList.value = true
    try {
      // The edition can change mid-flight (e.g. the variant resolves after mount),
      // and the skipped re-check would leave a stale result,
      // so loop until it settles.
      while (true) {
        const checkedEditionKey = getEditionKey()
        const checkedRevision = listRevision
        const isInList = await bookListStore.checkItemExists(nftClassId.value, priceIndex.value)
        if (checkedEditionKey === getEditionKey() && checkedRevision === listRevision) {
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

  // Watch for login status, account and selected edition changes
  watch([hasLoggedIn, getSessionWallet, priceIndex], checkBookListStatusDebounced)

  async function handleBookListButtonClick() {
    if (!hasLoggedIn.value) {
      await accountStore.login()
      if (!hasLoggedIn.value) return
    }

    if (isUpdatingBookList.value) {
      return // Prevent multiple simultaneous calls
    }

    isUpdatingBookList.value = true

    // The edition can change mid-save; the result then belongs to the old one,
    // and the watcher's own check answers for the new one.
    const targetClassId = nftClassId.value
    const targetPriceIndex = priceIndex.value
    const targetEditionKey = getEditionKey()
    // Read with the target, so the event and the toast describe what was toggled.
    const targetLogPayload = getLogPayload()
    const targetBookName = bookName.value
    const getIsTargetSelected = () => targetEditionKey === getEditionKey()
    const targetSessionWallet = getSessionWallet()

    // Right after an edition switch or a login, isInBookList describes something else,
    // and the background check may be pending or have failed silently;
    // so the click asks for its own edition's status, and reports a failure.
    let isTargetInList = isInBookList.value
    if (statusEditionKey !== targetEditionKey) {
      try {
        isTargetInList = await bookListStore.checkItemExists(targetClassId, targetPriceIndex)
      }
      catch (error) {
        await handleError(error, {
          title: bookListCopy.value.loadErrorTitle,
          logPrefix: 'product_page_book_list_check',
        })
        isUpdatingBookList.value = false
        return
      }
      // The list belongs to the account; one that changed meanwhile gets no toggle.
      if (getSessionWallet() !== targetSessionWallet) {
        isUpdatingBookList.value = false
        return
      }
    }
    const markTargetStatus = (isInList: boolean) => {
      listRevision += 1
      if (!getIsTargetSelected()) return
      isInBookList.value = isInList
      statusEditionKey = targetEditionKey
    }

    if (isTargetInList) {
      // Remove from book list
      useLogEvent('remove_from_cart', targetLogPayload)
      try {
        await bookListStore.removeItem(targetClassId, targetPriceIndex)
        markTargetStatus(false)
        toast.add({
          title: bookListCopy.value.removedToast,
          description: targetBookName,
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
      useLogEvent('add_to_wishlist', targetLogPayload)
      try {
        await bookListStore.addItem(targetClassId, targetPriceIndex)
        markTargetStatus(true)
        toast.add({
          title: bookListCopy.value.addedToast,
          description: targetBookName,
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
