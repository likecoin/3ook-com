import type { LocationQueryRaw } from 'vue-router'
import { getGenreI18nKey } from '~~/shared/utils/book-category'
import {
  getBookAudioAccess,
  getBookEntityName,
  getHasFreeEdition,
  getIsBookAudioHiddenForRead,
  getIsBookAudioPlusRequiredForRead,
  getIsPlusReadingRemoved,
} from '~~/shared/utils/bookstore'

export default function (
  { nftClassId, isOwnerInfoEnabled = false }: {
    nftClassId: string | Ref<string> | ComputedRef<string>
    // Off by default: this composable is instantiated once per card in book
    // grids, so fetching here would fan out one profile request per item.
    // Single-book contexts that render the owner opt in.
    isOwnerInfoEnabled?: MaybeRefOrGetter<boolean>
  },
) {
  const { t: $t } = useI18n()
  const localeRoute = useLocaleRoute()
  const localeString = useLocaleString()
  const queryCache = useQueryCache()
  const bookInfo = useEVMBookInfo({ nftClassId })
  const bookshelfStore = useBookshelfStore()
  const { normalizeURIToHTTP } = useURIParser()

  const bookstoreInfo = computed(() => {
    return getBookstoreInfoByNFTClassIdFromCache(queryCache, toValue(nftClassId))
  })

  const nftClassOwnerWalletAddress = computed(() => bookstoreInfo.value?.ownerWallet || '')
  const nftClassOwnerInfoQuery = useLikerInfoByWalletAddressQuery(nftClassOwnerWalletAddress, {
    enabled: isOwnerInfoEnabled,
  })
  const nftClassOwnerName = computed(() => nftClassOwnerInfoQuery.data.value?.displayName || '')
  const nftClassOwnerAvatar = computed(() => nftClassOwnerInfoQuery.data.value?.avatarSrc || '')

  const authorName = computed(() => getBookEntityName(bookInfo.author.value))

  // Per-locale listing copy wins; the plain string is the fallback for either.
  function getLocalizedCopy(copy: BookLocalizedCopy | undefined, fallback?: string): string {
    return (copy && localeString(copy as Record<string, string>)) || fallback || ''
  }

  const description = computed(() => {
    const info = bookstoreInfo.value
    return getLocalizedCopy(info?.descriptionFullByLocale, info?.descriptionFull)
      || getLocalizedCopy(info?.descriptionByLocale, info?.description)
  })

  const descriptionSummary = computed(() => {
    return bookstoreInfo.value?.descriptionSummary || ''
  })

  const isNonNFT = computed(() => getIsNonNFTProduct(bookstoreInfo.value?.productType))
  const isShipped = computed(() => getIsShippedProduct(bookstoreInfo.value?.productType))

  // Non-NFT products have no chain class, so their title and cover live on the listing.
  // Books keep the chain cover, and useEVMBookInfo already puts the listing name first.
  const listingAwareName = computed(() => (isNonNFT.value
    ? getLocalizedCopy(bookstoreInfo.value?.nameByLocale, bookstoreInfo.value?.name)
    : bookInfo.name.value))

  const listingAwareCoverSrc = computed(() => (isNonNFT.value
    ? bookstoreInfo.value?.productImageUrl || ''
    : bookInfo.coverSrc.value))

  const bookReviewInfo = computed(() => {
    if (!bookstoreInfo.value?.reviewURL) {
      return null
    }
    return {
      title: bookstoreInfo.value.reviewTitle || '',
      url: bookstoreInfo.value.reviewURL,
    }
  })

  const authorDescription = computed(() => {
    const author = bookInfo.author.value
    if (typeof author === 'object' && 'description' in author) return author.description
    return ''
  })

  const contributorGroups = computed(() => groupBookContributorsByRole(bookInfo.contributors.value))

  const contributorBios = computed(() => (
    bookInfo.contributors.value.filter(contributor => contributor.description)
  ))

  const publisherName = computed(() => getBookEntityName(bookInfo.publisher.value))

  const publisherDescription = computed(() => {
    const publisher = bookInfo.publisher.value
    if (typeof publisher === 'object' && 'description' in publisher) return publisher.description || ''
    return ''
  })

  // A product's brand is its real brand, not the storefront; on an
  // independent-author storefront the author is the strongest brand signal, so
  // prefer author, fall back to publisher/imprint then 3ook.com. Mirrors the API
  // catalog feed brand (likecoin-api-public catalogSource.ts resolveCatalogBrand).
  const brandName = computed(() => authorName.value || publisherName.value || '3ook.com')

  const formattedPublishedDate = computed(() => {
    return bookInfo.publishedDate.value?.toISOString().split('T')[0] || ''
  })

  const readActionEntryPoints = computed<ContentURL[]>(() => {
    const potentialAction = bookInfo.potentialAction.value
    let readAction: ReadAction | undefined
    if (potentialAction && potentialAction['@type'] === 'ReadAction') {
      readAction = potentialAction as ReadAction
    }
    let entryPoints: ReadActionEntryPoint[] = []
    if (readAction) {
      entryPoints = readAction.target || []
    }
    return entryPoints.map((entryPoint, index) => {
      const { contentType, url, name } = entryPoint
      return {
        url: normalizeURIToHTTP(url),
        name,
        type: extractContentTypeFromURL(contentType),
        index,
      }
    })
  })

  const contentURLs = computed<ContentURL[]>(() => {
    if (readActionEntryPoints.value.length) {
      return readActionEntryPoints.value
    }
    return bookInfo.sameAs.value.map((url: string, index: number) => ({
      url: normalizeURIToHTTP(url),
      name: extractFilenameFromContentURL(url),
      type: extractContentTypeFromURL(url),
      index,
    }))
  })

  const sortedContentURLs = computed(() => {
    return [...contentURLs.value].sort(compareContentURL)
  })

  const defaultContentURL = computed(() => {
    return contentURLs.value.find(url => url.type === 'epub') || contentURLs.value[0]
  })

  const getReaderRoute = computed(() => ({
    nftId,
    contentURL: inputContentURL,
    shouldCustomMessageDisabled = false,
    isPreview = false,
  }: {
    nftId?: string
    contentURL?: ContentURL
    shouldCustomMessageDisabled?: boolean
    isPreview?: boolean
  }) => {
    const contentURL = inputContentURL || defaultContentURL.value
    if (!contentURL) return undefined

    const { type, index } = contentURL
    const query: Record<string, string | number> = {
      nft_class_id: toValue(nftClassId).toLowerCase(),
      index: index,
    }
    if (isPreview) {
      // Preview is a distinct file variant server-side; it conflicts with
      // nft_id, so never carry one alongside.
      query.preview = '1'
    }
    else if (nftId !== undefined) {
      // NOTE: Reader will fetch nftId from the current user if not provided
      query.nft_id = nftId
    }
    if (shouldCustomMessageDisabled) {
      query.custom_message = '0'
    }
    return localeRoute({
      name: `reader-${type}`,
      query,
    })
  })

  const inLanguage = computed(() => {
    return bookstoreInfo.value?.inLanguage || bookInfo.inLanguage.value || 'zh'
  })

  const contentTypes = computed(() => {
    const types = contentURLs.value.map(({ type }) => type)
    return [...new Set(types.filter(type => type !== 'unknown'))]
  })

  const formattedContentTypes = computed(() => contentTypes.value.map((type) => {
    switch (type) {
      case 'pdf':
        return 'PDF'
      case 'epub':
        return 'EPUB'
      default:
        return $t('other_file_type')
    }
  }).join($t('text_separator_comma')))

  const isHidden = computed(() => {
    return bookstoreInfo.value?.isHidden || false
  })

  const isAdultOnly = computed(() => {
    return bookstoreInfo.value?.isAdultOnly || false
  })

  const hasBookstoreInfo = computed(() => !!bookstoreInfo.value)

  // Holding the listing beats the flag: the owner and moderators receive their own
  // pending-review or rejected book, so it is never withheld from them whatever a later
  // anonymous refresh of the same class reports.
  const isWithheldPendingReview = computed(() => {
    return !bookstoreInfo.value
      && !!getIsBookstorePendingReviewFromCache(queryCache, toValue(nftClassId))
  })

  const { getIsRegionRestricted, getIsRegionConcealed, getIsRegionUnsupported } = useBookRegionGate()
  const isRegionRestricted = computed(() => {
    return getIsRegionRestricted(bookstoreInfo.value?.restrictedTerritories)
  })

  const isRegionConcealed = computed(() => {
    return getIsRegionConcealed(bookstoreInfo.value?.restrictedTerritories)
  })

  // What the buy CTA gates on: compliance blocks plus the shipping allow-list.
  const isRegionUnsupported = computed(() => {
    return getIsRegionUnsupported({
      restrictedTerritories: bookstoreInfo.value?.restrictedTerritories,
      availableTerritories: bookstoreInfo.value?.availableTerritories,
    })
  })

  const isApprovedForSale = computed(() => {
    return bookstoreInfo.value?.isApprovedForSale || false
  })

  const isApprovedForIndexing = computed(() => {
    return bookstoreInfo.value?.isApprovedForIndexing || false
  })

  const isApprovedForAds = computed(() => {
    return bookstoreInfo.value?.isApprovedForAds || false
  })

  const isCustomMessageEnabled = computed(() => {
    return bookstoreInfo.value?.enableCustomMessagePage || false
  })

  const isDownloadable = computed(() => {
    // A withheld listing hides its DRM setting too, so a buyer's copy stays locked.
    return !isWithheldPendingReview.value && !bookstoreInfo.value?.hideDownload
  })

  const audioAccess = computed(() => getBookAudioAccess(bookstoreInfo.value))

  // Hidden for everyone; a 'plus-reading' book is decided per read instead.
  const isAudioHidden = computed(() => audioAccess.value === 'none')

  const isAudioPlusReadingOnly = computed(() => audioAccess.value === 'plus-reading')

  // Reactive when called inside a computed; `isLibraryBook` is only known in the reader.
  function getIsAudioHiddenForRead(context: { isLibraryBook: boolean, isLikerPlus: boolean }) {
    return getIsBookAudioHiddenForRead(bookstoreInfo.value, context)
  }

  function getIsAudioPlusRequiredForRead(context: { isLibraryBook: boolean, isLikerPlus: boolean }) {
    return getIsBookAudioPlusRequiredForRead(bookstoreInfo.value, context)
  }

  // Plus has nothing to add to a merch order, so non-NFT goods never upsell it.
  const isUpsellDisabled = computed(() => {
    return isNonNFT.value || bookstoreInfo.value?.hideUpsell || false
  })

  const isPlusPromoEnabled = computed(() => {
    return bookstoreInfo.value?.plusPromoEnabled || false
  })

  const isPlusPromoYearly = computed(() => bookstoreInfo.value?.plusPromoPeriod === 'year')

  const isPlusReadingEnabled = computed(() => {
    return bookstoreInfo.value?.isPlusReadingEnabled || false
  })

  const isPlusReadingRemoved = computed(() => getIsPlusReadingRemoved(bookstoreInfo.value))

  const isPreviewEnabled = computed(() => {
    return bookstoreInfo.value?.isPreviewEnabled || false
  })

  const hasFreeEdition = computed(() => getHasFreeEdition(bookstoreInfo.value?.prices))

  // Non-Plus readers may borrow a Plus-reading book when it also has a free edition.
  const isFreeBorrowEnabled = computed(() => {
    return isPlusReadingEnabled.value && hasFreeEdition.value
  })

  const formattedReadingMethods = computed(() => {
    const methods: string[] = []
    if (isDownloadable.value) {
      methods.push($t('reading_method_download_file'))
    }
    return methods.join($t('text_separator_slash'))
  })

  const formattedTTSSupportLabel = computed(() => {
    return isAudioHidden.value ? $t('product_page_tts_disabled') : $t('product_page_tts_enabled')
  })

  const tableOfContents = computed(() => {
    return bookstoreInfo.value?.tableOfContents || ''
  })

  const previewContent = computed(() => {
    return bookstoreInfo.value?.previewContent || ''
  })

  const genre = computed(() => {
    return bookstoreInfo.value?.genre
  })

  const localizedGenre = computed(() => {
    if (!genre.value) return ''
    const i18nKey = getGenreI18nKey(genre.value)
    return i18nKey ? $t(i18nKey) : genre.value
  })

  const keywords = computed(() => {
    return bookstoreInfo.value?.keywords?.filter(keyword => !!keyword) || []
  })

  const promotionalImages = computed(() => {
    return bookstoreInfo.value?.promotionalImages || []
  })

  const promotionalVideos = computed(() => {
    return bookstoreInfo.value?.promotionalVideos || []
  })

  function formatPricingItem(item: BookstorePrice) {
    return {
      index: item.index,
      name: localeString(item.name),
      description: localeString(item.description),
      price: item.price,
      priceInDecimalByCurrency: item.priceInDecimalByCurrency,
      // USD, like `price`: the API sends only the cents value.
      plusPrice: item.plusPriceInDecimal !== undefined ? item.plusPriceInDecimal / 100 : undefined,
      plusPriceInDecimalByCurrency: item.plusPriceInDecimalByCurrency,
      currency: item.price > 0 ? 'USD' : '',
      isSoldOut: item.isSoldOut,
      canTip: item.isAllowCustomPrice && item.isTippingEnabled,
      isAutoDeliver: item.isAutoDeliver,
    }
  }

  const pricingItems = computed(() => {
    return (bookstoreInfo.value?.prices || [])
      .filter(item => !item.isUnlisted)
      .map(formatPricingItem)
  })

  // Not for sale: shown only for a book with nothing listed.
  const unlistedPricingItems = computed(() => {
    return (bookstoreInfo.value?.prices || [])
      .filter(item => item.isUnlisted)
      .map(formatPricingItem)
  })

  // A delisted book (every edition unlisted) still shows its prices, but none can be bought;
  // it may remain approved for sale, so purchase gates must check this flag rather than approval.
  const isDisplayOnly = computed(() => (
    !pricingItems.value.length
    && unlistedPricingItems.value.length > 0
  ))

  // Feeds the price on book cards; a delisted book falls back to its unlisted editions.
  const minPricingItem = computed(() => {
    const items = isDisplayOnly.value ? unlistedPricingItems.value : pricingItems.value
    if (!items.length) return undefined
    return items.reduce((min, item) => (item.price < min.price ? item : min))
  })

  const minPrice = computed(() => minPricingItem.value?.price ?? 0)

  const userOwnedNFTIds = computed(() => {
    return bookshelfStore.getTokenIdsByNFTClassId(toValue(nftClassId))
  })

  const firstUserOwnedNFTId = computed(() => userOwnedNFTIds.value[0])

  const authorPageRoute = computed(() => getAuthorPageRoute())

  function getAuthorPageRoute(options?: { llMedium?: string, llSource?: string, isLibrary?: boolean }) {
    const query: Record<string, string> = {
      author: authorName.value,
    }

    if (options?.llMedium) {
      query.ll_medium = options.llMedium
    }

    if (options?.llSource) {
      query.ll_source = options.llSource
    }

    return localeRoute({
      name: options?.isLibrary ? 'library' : 'store',
      query,
    })
  }

  const productPageRoute = computed(() => getProductPageRoute())

  function getProductPageRoute(options?: {
    llMedium?: string
    llSource?: string
    hash?: string
    isLibrary?: boolean
    query?: LocationQueryRaw
  }) {
    const query: LocationQueryRaw = { ...options?.query }

    if (options?.llMedium) {
      query.ll_medium = options.llMedium
    }

    if (options?.llSource) {
      query.ll_source = options.llSource
    }

    return localeRoute({
      name: options?.isLibrary ? 'library-nftClassId' : 'store-nftClassId',
      params: { nftClassId: toValue(nftClassId) },
      query: Object.keys(query).length > 0 ? query : undefined,
      hash: options?.hash,
    })
  }

  function getIsAutoDelivery(index?: number) {
    return bookstoreInfo.value?.prices.find(item => item.index === index)?.isAutoDeliver || false
  }

  return {
    ...bookInfo,
    // Must follow the spread: these shadow `bookInfo`'s chain-sourced versions.
    name: listingAwareName,
    coverSrc: listingAwareCoverSrc,

    isNonNFT,
    isShipped,
    nftClassOwnerWalletAddress,
    nftClassOwnerName,
    authorName,
    authorDescription,
    contributorGroups,
    contributorBios,
    publisherName,
    publisherDescription,
    brandName,
    formattedPublishedDate,
    nftClassOwnerAvatar,
    description,
    descriptionSummary,
    bookReviewInfo,
    inLanguage,

    contentURLs,
    sortedContentURLs,
    defaultContentURL,
    contentTypes,
    formattedContentTypes,

    bookstoreInfo,
    isCustomMessageEnabled,
    isHidden,
    isAdultOnly,
    hasBookstoreInfo,
    isWithheldPendingReview,
    isRegionRestricted,
    isRegionConcealed,
    isRegionUnsupported,
    isApprovedForSale,
    isApprovedForIndexing,
    isApprovedForAds,
    isDownloadable,
    isAudioHidden,
    isAudioPlusReadingOnly,
    getIsAudioHiddenForRead,
    getIsAudioPlusRequiredForRead,
    isUpsellDisabled,
    isPlusPromoEnabled,
    isPlusPromoYearly,
    isPlusReadingEnabled,
    isPlusReadingRemoved,
    isPreviewEnabled,
    hasFreeEdition,
    isFreeBorrowEnabled,
    formattedTTSSupportLabel,
    formattedReadingMethods,
    tableOfContents,
    previewContent,
    genre,
    localizedGenre,
    keywords,
    promotionalImages,
    promotionalVideos,

    pricingItems,
    unlistedPricingItems,
    isDisplayOnly,
    minPricingItem,
    minPrice,

    userOwnedNFTIds,
    firstUserOwnedNFTId,

    authorPageRoute,
    getAuthorPageRoute,
    productPageRoute,
    getProductPageRoute,
    getReaderRoute,

    getIsAutoDelivery,
  }
}
