<template>
  <main class="justify-center items-center min-h-svh mb-safe p-6 laptop:py-12">
    <template v-if="!hasLoggedIn">
      <p
        class="text-center text-gray-500 mb-4"
        v-text="$t('claim_page_login_cta_description')"
      />
      <LoginPanel
        class="max-w-[348px] w-full p-6 pt-8 rounded-[20px] bg-white"
        @connect="handleConnect"
      />
    </template>
    <template v-else>
      <!-- Gift Message Banner -->
      <div
        v-if="cartGiftInfo"
        class="w-full max-w-[348px] mb-6 p-4 rounded-xl bg-theme-cyan/10 text-center"
      >
        <UIcon
          name="i-material-symbols-featured-seasonal-and-gifts-rounded"
          class="text-theme-cyan"
          :size="32"
        />
        <p class="mt-2 font-bold text-theme-cyan">
          {{ $t('claim_page_gift_from', { name: cartGiftInfo.fromName || $t('claim_page_gift_anonymous') }) }}
        </p>
        <p
          v-if="cartGiftInfo.message"
          class="mt-1 text-sm text-muted italic"
          v-text="cartGiftInfo.message"
        />
      </div>

      <BookPlusPromoAlert
        v-if="isPlusPromoBannerVisible"
        class="w-full max-w-[348px] mb-6"
        :title="plusPromoTitle"
        :description="plusPromoDescription"
      />

      <BookLoadingScreen
        :book-name="bookInfo?.name.value"
        :book-cover-src="bookCoverSrc"
        :icon="claimIcon"
        :icon-label="claimTitle"
        :loading-label="currentLoadingLabel"
        :is-printing="!canStartReading && !isDeliveryTimedOut"
        :has-arrived="canStartReading"
      >
        <template
          v-if="canStartReading"
          #footer
        >
          <UButton
            :to="readerRoute"
            :label="$t('claim_page_start_reading_button_label')"
            size="xl"
            color="neutral"
            block
            @click="handleStartReadingButtonClick"
          />
          <UButton
            :label="$t('claim_page_back_to_bookstore_button_label')"
            size="xl"
            variant="ghost"
            block
            :to="backToStoreRoute"
          />
        </template>
        <template
          v-else-if="isDeliveryTimedOut"
          #footer
        >
          <span
            class="max-w-[348px] px-4 text-xs text-muted"
            v-text="$t('claim_page_delivery_timeout_description')"
          />
          <UButton
            class="max-w-[348px] mt-2"
            :to="shelfRoute"
            :label="$t('claim_page_go_to_bookshelf_button_label')"
            size="xl"
            color="neutral"
            block
            @click="handleGoToShelfButtonClick"
          />
          <UButton
            class="max-w-[348px]"
            :label="$t('claim_page_retry_delivery_button_label')"
            size="xl"
            variant="ghost"
            block
            @click="handleRetryDeliveryButtonClick"
          />
        </template>
        <template
          v-else-if="!isLoading && !isAutoDeliver"
          #footer
        >
          <span
            class="px-6 text-xs text-muted"
            v-text="$t(bookInfo.isNonNFT.value ? 'claim_page_description_await_for_shipping' : 'claim_page_description_await_for_delivery')"
          />
          <UButton
            class="max-w-[348px] mt-2"
            :label="$t('claim_page_back_to_bookstore_button_label')"
            size="xl"
            block
            :to="backToStoreRoute"
          />
        </template>
      </BookLoadingScreen>
      <CollectorMessageModal
        v-model:open="isOpenCollectorMessageModal"
        :book-cover-src="bookCoverSrc"
        :book-name="bookInfo.name.value"
        :book-author="bookInfo.authorName.value"
        :payment-id="paymentId"
        :claiming-token="claimingToken"
        :nft-class-id="nftClassId"
      />
    </template>
  </main>
</template>

<script setup lang="ts">
definePageMeta({ name: 'claim-page', layout: false })

useHead({
  meta: [{ name: 'robots', content: 'noindex, nofollow' }],
})

const { t: $t } = useI18n()
const bookPurchaseSessionAPI = useBookPurchaseSessionAPI()
const localeRoute = useLocaleRoute()
const getRouteQuery = useRouteQuery()
const { loggedIn: hasLoggedIn, user } = useUserSession()
const { isApp } = useAppDetection()
const accountStore = useAccountStore()
const queryCache = useQueryCache()
const bookshelfStore = useBookshelfStore()
const bookListStore = useBookListStore()
const { errorModal, handleError } = useErrorHandler()

const route = useRoute()
const cartId = computed(() => getRouteQuery('cart_id'))
const claimingToken = computed(() => getRouteQuery('claiming_token'))
const paymentId = computed(() => getRouteQuery('payment_id'))
const isRedirected = computed(() => !!getRouteQuery('redirect'))

const isLoading = ref(true)
const isOpenCollectorMessageModal = ref(false)

const baseLoadingLabels = computed(() => [
  $t('claim_page_loading_step_1'),
  $t('claim_page_loading_step_2'),
])

const finalLoadingLabelVariants = computed(() => [
  $t('claim_page_loading_step_3'),
  $t('claim_page_loading_step_3_alt_1'),
  $t('claim_page_loading_step_3_alt_2'),
  $t('claim_page_loading_step_3_alt_3'),
  $t('claim_page_loading_step_3_alt_4'),
  $t('claim_page_loading_step_3_alt_5'),
  $t('claim_page_loading_step_3_alt_6'),
  $t('claim_page_loading_step_3_alt_7'),
  $t('claim_page_loading_step_3_alt_8'),
  $t('claim_page_loading_step_3_alt_9'),
])

const loadingLabelIndex = ref(0)
const randomVariantIndex = ref(0)

const currentLoadingLabel = computed(() => {
  if (loadingLabelIndex.value < baseLoadingLabels.value.length - 1) {
    return baseLoadingLabels.value[loadingLabelIndex.value] || $t('claim_page_loading_label')
  }
  else {
    return finalLoadingLabelVariants.value[randomVariantIndex.value] || $t('claim_page_loading_label')
  }
})

const {
  pause: pauseLoadingLabelAnimation,
  resume: resumeLoadingLabelAnimation,
} = useIntervalFn(() => {
  if (loadingLabelIndex.value < baseLoadingLabels.value.length - 1) {
    loadingLabelIndex.value++
  }
  else {
    randomVariantIndex.value = Math.floor(Math.random() * finalLoadingLabelVariants.value.length)
  }
}, 3000, { immediate: false })

function startLoadingLabelAnimation() {
  loadingLabelIndex.value = 0
  randomVariantIndex.value = 0
  resumeLoadingLabelAnimation()
}

function stopLoadingLabelAnimation() {
  pauseLoadingLabelAnimation()
}

if (!cartId.value || !claimingToken.value || !paymentId.value) {
  throw createError({
    statusCode: 400,
    message: $t('claim_page_missing_parameters'),
    fatal: true,
  })
}

const cartData = ref<FetchCartStatusByIdResponseData | null>(null)
const status = computed(() => cartData.value?.status)
const cartGiftInfo = computed(() => cartData.value?.giftInfo)
const isClaimed = ref(!!status.value && ['completed', 'done', 'pending', 'pendingNFT'].includes(status.value))
const isClaiming = ref(false)

const nftClassId = computed(() => cartData.value?.classIds[0] || '')

const bookInfo = useBookInfo({ nftClassId })
const { getResizedImageURL } = useImageResize()
const bookCoverSrc = computed(() => getResizedImageURL(bookInfo.coverSrc.value, { size: 400 }))

// TODO: Handle multiple items in the cart
const isAutoDeliver = computed(() => isItemAutoDeliver.value || allItemsDelivered.value)
const isItemAutoDeliver = computed(() => bookInfo.getIsAutoDelivery(cartData.value?.classIdsWithPrice?.[0]?.priceIndex))
const allItemsDelivered = ref(false)

const claimingWallet = computed(() => user.value?.evmWallet)

const receivedNFTId = computed(() => bookInfo.firstUserOwnedNFTId.value)
const canStartReading = computed(() => !!receivedNFTId.value)

const {
  isChecking: isCheckingItemsDelivery,
  hasTimedOut: hasDeliveryTimedOut,
  hasBypassedIndexer,
  start: startDeliveryCheck,
  retry: retryDeliveryCheck,
} = useClaimDelivery({
  isDelivered: () => canStartReading.value,
  canAutoDeliver: () => isAutoDeliver.value,
  checkIndexer: checkItemsDeliveryThroughIndexer,
  checkContract: async (signal) => {
    if (!nftClassId.value || !claimingWallet.value) return false
    return await bookshelfStore.fetchNFTByNFTClassIdAndOwnerWalletAddressThroughContract(
      nftClassId.value,
      claimingWallet.value,
      { signal },
    )
  },
  onTimeout: () => {
    useLogEvent('claim_timeout', { nft_class_id: nftClassId.value })
  },
  onRecoveryShown: () => {
    useLogEvent('claim_timeout_recovery_shown', {
      nft_class_id: nftClassId.value,
      cart_id: cartId.value,
    })
  },
  onRecovered: ({ source, hasBypassedIndexer: didBypassIndexer }) => {
    useLogEvent('claim_timeout_recovered', {
      nft_class_id: nftClassId.value,
      cart_id: cartId.value,
      source,
      bypassed_indexer: didBypassIndexer,
    })
  },
})

const isDeliveryTimedOut = computed(() => hasDeliveryTimedOut.value && !canStartReading.value)

const claimIcon = computed(() =>
  isDeliveryTimedOut.value
    ? 'i-material-symbols-schedule-rounded'
    : 'i-material-symbols-check-circle-rounded',
)

const claimTitle = computed(() => {
  if (isLoading.value) {
    return $t('claim_page_title')
  }
  if (canStartReading.value) {
    return $t('claim_page_start_reading_footer_label')
  }
  if (isDeliveryTimedOut.value) {
    return $t('claim_page_delivery_timeout_title')
  }
  if (!isAutoDeliver.value) {
    return $t('claim_page_title_await_for_delivery')
  }
  return $t('claim_page_title')
})

const shouldAnimateLoadingLabel = computed(() => {
  return (
    !canStartReading.value
    && (isClaiming.value || (isCheckingItemsDelivery.value && !isDeliveryTimedOut.value))
  )
})

watch(shouldAnimateLoadingLabel, (isActive) => {
  if (isActive) {
    startLoadingLabelAnimation()
  }
  else {
    stopLoadingLabelAnimation()
  }
})

const readerRoute = computed(() => bookInfo.getReaderRoute.value({
  nftId: receivedNFTId.value,
  shouldCustomMessageDisabled: hasBypassedIndexer.value,
}))

const shelfRoute = computed(() => localeRoute({ name: 'shelf' }))

const plusPromoTitle = computed(() => $t(bookInfo.isPlusPromoYearly.value ? 'claim_page_plus_promo_title_yearly' : 'claim_page_plus_promo_title'))
const plusPromoDescription = computed(() => $t(bookInfo.isPlusPromoYearly.value ? 'claim_page_plus_promo_description_yearly' : 'claim_page_plus_promo_description'))

const isPlusPromoBannerVisible = computed(() => {
  return bookInfo.isPlusPromoEnabled.value && !user.value?.isLikerPlus && !isApp.value
})

// Members who subscribed through an affiliate (including a yearly checkout gift)
// return to that affiliate's curated store view rather than the bare store, so
// they discover the books their exclusive voice covers.
const backToStoreRoute = computed(() => {
  const affiliateFrom = user.value?.plusAffiliateFrom
  return localeRoute(affiliateFrom
    ? { name: 'store', query: { affiliate: affiliateFrom } }
    : { name: 'store' })
})

onMounted(async () => {
  isLoading.value = true
  let retries = 0
  const maxRetries = 3
  while (retries < maxRetries) {
    try {
      const data = await bookPurchaseSessionAPI.fetchCartStatusById({
        cartId: cartId.value,
        token: claimingToken.value,
      })
      cartData.value = data
      isClaimed.value = !!status.value && ['completed', 'done', 'pending', 'pendingNFT'].includes(status.value)
      break
    }
    catch (error) {
      const { statusCode, message } = parseError(error)
      if (statusCode === 404 && retries < maxRetries - 1) {
        retries++
        await sleep(3000)
        continue
      }
      console.error('Error fetching cart data:', error)
      throw createError({
        statusCode,
        message,
        fatal: true,
      })
    }
  }

  // TODO: Handle multiple items in the cart
  if (!cartData.value?.classIds?.[0]) {
    throw createError({
      message: $t('error_reader_fetch_metadata_failed'),
      fatal: true,
    })
  }

  try {
    await fetchNFTClassAggregatedMetadataThroughCache(queryCache, cartData.value.classIds[0])
  }
  catch (error) {
    console.error('Error fetching NFT class metadata:', error)
    const { statusCode } = parseError(error)
    throw createError({
      statusCode,
      message: $t('error_reader_fetch_metadata_failed'),
      fatal: true,
    })
  }

  // Check and remove items from book list if they match the cart data
  checkAndRemoveBookListItems()

  if (isRedirected.value) {
    logPurchaseEvent()
  }

  isLoading.value = false
  if (hasLoggedIn.value) {
    startClaimFlow()
  }
})

async function checkItemsDeliveryThroughIndexer() {
  if (!claimingWallet.value || !nftClassId.value) return false
  // TODO: Handle multiple items
  // Check if the NFT class is already on the bookshelf
  const fetchedTokenNFTClassIds = await bookshelfStore.fetchItems({
    isRefresh: true,
    walletAddress: claimingWallet.value,
    shouldForceFetchSettings: false,
  })
  return fetchedTokenNFTClassIds.includes(nftClassId.value.toLowerCase())
}

function openCollectorModal() {
  if (isOpenCollectorMessageModal.value) return
  isOpenCollectorMessageModal.value = true
}

async function runDeliveryCheck(action: () => Promise<void>) {
  try {
    await action()
  }
  catch (error) {
    await handleError(error, {
      logPrefix: 'Check Items Delivery',
      onClose: () => {
        navigateTo(shelfRoute.value)
      },
    })
  }
}

async function waitForItemsDelivery() {
  await runDeliveryCheck(startDeliveryCheck)
}

function handleGoToShelfButtonClick() {
  useLogEvent('claim_timeout_go_to_shelf', {
    nft_class_id: nftClassId.value,
    cart_id: cartId.value,
  })
}

async function handleRetryDeliveryButtonClick() {
  useLogEvent('claim_timeout_retry', {
    nft_class_id: nftClassId.value,
    cart_id: cartId.value,
  })
  await runDeliveryCheck(retryDeliveryCheck)
}

async function startClaimingItems() {
  if (isClaiming.value) return

  try {
    isClaiming.value = true
    useLogEvent('claim_started', { nft_class_id: nftClassId.value, cart_id: cartId.value })

    if (!claimingWallet.value) {
      throw createError({
        statusCode: 401,
        message: $t('claim_page_no_wallet_connected'),
        fatal: true,
      })
    }

    const data = await bookPurchaseSessionAPI.claimCartById({
      cartId: cartId.value,
      token: claimingToken.value,
      paymentId: paymentId.value,
      wallet: claimingWallet.value,
    })
    if (data.allItemsAutoClaimed) {
      allItemsDelivered.value = true
    }
    else if (
      data.newClaimedNFTs
      && !data.newClaimedNFTs.length
      && data.errors?.length
    ) {
      throw createError({
        statusCode: 400,
        message: data.errors[0]?.error,
        fatal: true,
      })
    }
    isClaimed.value = true
  }
  catch (error) {
    const errorMessage = getErrorMessage(error)
    // If cart was already claimed (e.g. by server auto-claim), silently continue
    if (errorMessage === 'CART_ALREADY_CLAIMED_BY_WALLET' || errorMessage === 'CART_ALREADY_CLAIMED') {
      isClaimed.value = true
    }
    else {
      useLogEvent('claim_error', {
        nft_class_id: nftClassId.value,
        error_message: getErrorMessage(error),
      })
      await handleError(error, {
        title: $t('claim_page_claim_error'),
        customHandlerMap: {
          CART_ALREADY_CLAIMED_BY_OTHER: {
            description: $t('claim_page_cart_already_claimed'),
            onClose: () => {
              isClaimed.value = true
            },
          },
        },
        logPrefix: 'Claim Items',
        onClose: () => {
          navigateTo(localeRoute({ name: 'store' }))
        },
      })
    }
  }
  finally {
    isClaiming.value = false
  }

  if (isClaimed.value) {
    // Check if the items are already in the bookshelf after claiming
    await waitForItemsDelivery()
  }
}

function startClaimFlow() {
  if (isClaimed.value) {
    waitForItemsDelivery()
  }
  else {
    startClaimingItems()
  }
}

async function handleConnect({ id: connectorId, email }: { id: string, email?: string }) {
  if (hasLoggedIn.value) return
  await accountStore.login({ connectorId, email })
}

async function checkAndRemoveBookListItems() {
  try {
    const cartItems = cartData.value?.classIdsWithPrice || []
    const removeItemPromises: Promise<void>[] = []
    for (const item of cartItems) {
      removeItemPromises.push(
        bookListStore.checkItemExists(item.classId, item.priceIndex).then((isExistingItem) => {
          if (isExistingItem) return bookListStore.removeItem(item.classId, item.priceIndex)
        }),
      )
    }
    await Promise.all(removeItemPromises)
  }
  catch (error) {
    console.error('Error processing checkout book list:', error)
  }
}

async function logPurchaseEvent() {
  try {
    const coupon = cartData.value?.coupon
    useLogEvent('purchase', {
      transaction_id: cartId.value,
      value: cartData.value?.price,
      currency: 'USD',
      items: cartData.value?.classIdsWithPrice.map((item) => {
        const {
          classId,
          priceIndex,
          quantity,
          price,
        } = item
        return {
          id: `${classId}-${priceIndex}`,
          quantity,
          price,
          name: bookInfo?.name.value,
          currency: 'USD',
          google_business_vertical: 'retail',
        }
      }),
      promotion_id: coupon || (user.value?.isLikerPlus ? 'plus' : undefined),
      promotion_name: coupon || (user.value?.isLikerPlus ? 'plus' : undefined),
    })

    // Remove redirect parameter to prevent duplication on page refresh
    await navigateTo({
      ...route,
      query: {
        ...route.query,
        redirect: undefined,
      },
    }, { replace: true })
  }
  catch (error) {
    console.error('Error logging purchase event:', error)
  }
}

function handleStartReadingButtonClick() {
  if (!readerRoute.value) {
    errorModal.open({
      title: $t('claim_page_content_url_not_found_error'),
      onClose: () => {
        navigateTo(localeRoute({ name: 'shelf' }))
      },
    })
  }
}

watch(hasLoggedIn, (value) => {
  if (value) {
    startClaimFlow()
  }
})

const preferredMotion = usePreferredReducedMotion()

// Outlasts the cover-settle animation (--book-arrive-duration in main.css) so
// the modal opens after the cover lands rather than over it. Skipped under
// reduced motion, where main.css disables the arrival animation entirely.
const COLLECTOR_MODAL_DELAY_MS = 800

// Manual-delivery items never arrive on this page, so the collector message
// prompt opens once claiming settles instead of waiting for delivery.
const isClaimSettledWithoutDelivery = computed(() =>
  isClaimed.value && !isAutoDeliver.value && !isLoading.value && !isClaiming.value)

watch([hasLoggedIn, canStartReading, isClaimSettledWithoutDelivery], async () => {
  // Messages go to the author, which makes no sense for merch.
  if (!hasLoggedIn.value || isOpenCollectorMessageModal.value || bookInfo.isNonNFT.value) return

  if (canStartReading.value) {
    if (preferredMotion.value !== 'reduce') await sleep(COLLECTOR_MODAL_DELAY_MS)
    // Every condition is rechecked: the watcher can fire again while this one
    // sleeps, and reopening a modal the user dismissed meanwhile is worse than
    // not showing it at all.
    if (!hasLoggedIn.value || !canStartReading.value || isOpenCollectorMessageModal.value) return
    openCollectorModal()
  }
  else if (isClaimSettledWithoutDelivery.value) {
    openCollectorModal()
  }
}, { immediate: true })
</script>
