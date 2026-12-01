export interface BookstoreCMSProduct {
  id: string
  classId?: string
  classIds?: string[]
  title?: string
  titles?: string[]
  imageUrl?: string
  imageUrls?: string[]
  locales?: string[]
  isDRMFree: boolean
  isAdultOnly?: boolean
  // ISO country codes the storefront must not offer this book in (e.g. ['HK']).
  restrictedTerritories?: string[]
  // The inverse of restrictedTerritories: the only regions this may be offered in.
  // Absent means everywhere. Set on merch that ships to one market only.
  availableTerritories?: string[]
  // Absent means 'book' — only non-book products carry the discriminator.
  productType?: BookProductType
  isPlusReadingEnabled?: boolean
  isMultiple?: boolean
  minPrice?: number
  minPriceInDecimalByCurrency?: BookPriceInDecimalByCurrency
  timestamp?: number
  totalStaked?: bigint
  stakerCount?: number
  // Recommendation metadata, read by the For You scorer and stripped before
  // responding. Absent on sources that don't supply them; `keywords` is already
  // run through filterMeaningfulKeywords by every normalizer that sets it.
  genre?: string
  authorName?: string
  keywords?: string[]
}

export interface FetchBookstoreCMSProductsResponseData {
  records: Array<BookstoreCMSProduct>
  offset?: string
  hasMore?: boolean
}

export interface FetchBookstoreForYouResponseData extends FetchBookstoreCMSProductsResponseData {
  // False when the user lacks reading signal and the popular list is served instead.
  isPersonalized: boolean
  // Identifies the exact ranked list, so an impression and a click on the same
  // feed join to one row rather than being compared across recomputes.
  feedId: string
  // Identifies this one serving. `feedId` answers "same ranking?" and collapses
  // every reader of the shared fallback into one row; this answers "same
  // showing?", which is what makes CTR@rank computable. Both, never one.
  feedServeId: string
}

// Keeps `isPersonalized`, `feedId` and `feedServeId` paired with the ids they describe.
export interface BookRecommendations {
  nftClassIds: string[]
  isPersonalized: boolean
  feedId: string
  feedServeId: string
}

export interface BookstoreCMSTag {
  id: string
  name: {
    zh: string
    en: string
  }
  description: {
    zh: string
    en: string
  }
  isPublic: boolean
  isForLibrary: boolean
  isForStore: boolean
  isConditional: boolean
}

export interface FetchBookstoreCMSTagsResponseData {
  records: Array<BookstoreCMSTag>
  offset?: string
}

export interface BookListItem {
  nftClassId: string
  priceIndex: number
  timestamp?: number
}

declare global {
  interface BookstoreItem {
    totalStaked?: bigint
    stakerCount?: number
    likeRank?: number
    id?: string
    classId?: string
    classIds?: string[]
    title?: string
    titles?: string[]
    imageUrl?: string
    imageUrls?: string[]
    locales?: string[]
    isDRMFree?: boolean
    isAdultOnly?: boolean
    restrictedTerritories?: string[]
    productType?: BookProductType
    isPlusReadingEnabled?: boolean
    isMultiple?: boolean
    minPrice?: number
    minPriceInDecimalByCurrency?: BookPriceInDecimalByCurrency
    timestamp?: number
  }

  interface BookstoreItemList {
    items: BookstoreItem[]
    isFetchingItems: boolean
    hasFetchedItems: boolean
    nextItemsKey: number | string | undefined
    mayHaveMore?: boolean
    isPartial?: boolean
  }

  // Per-currency price overrides from the API, in that currency's minor units
  // (e.g. cents). A missing currency falls back to ladder conversion.
  interface BookPriceInDecimalByCurrency {
    hkd?: number
    twd?: number
  }

  interface BookstorePrice {
    index: number
    price: number
    priceInDecimalByCurrency?: BookPriceInDecimalByCurrency
    name: {
      en: string
      zh: string
    } | string
    description: {
      en: string
      zh: string
    } | string
    stock: number
    isSoldOut: boolean
    isAutoDeliver: boolean
    isUnlisted: boolean
    autoMemo: string
    isAllowCustomPrice: boolean
    isTippingEnabled: boolean
    // Non-NFT products only: an explicit member price (USD cents) that replaces
    // the flat Plus book discount, so the two never stack. Eligibility is
    // getIsEligibleForPlusPrice; the API re-checks it at checkout.
    plusPriceInDecimal?: number
    plusPriceInDecimalByCurrency?: BookPriceInDecimalByCurrency
    order: number
  }

  interface BookstoreInfo {
    id: string
    classId: string
    evmClassId?: string
    redirectClassId?: string
    prices: BookstorePrice[]
    inLanguage: string
    isSoldOut: boolean
    stock: number
    ownerWallet: string
    mustClaimToView: boolean
    isHidden: boolean
    // Only ever present for the owner/moderator: the API withholds the whole
    // listing from everyone else while it is pending review.
    isPendingReview?: boolean
    isApprovedForSale: boolean
    isApprovedForIndexing: boolean
    isApprovedForAds: boolean
    isAdultOnly?: boolean
    restrictedTerritories?: string[]
    availableTerritories?: string[]
    // Absent means 'book'. Non-NFT products reuse the listing pipeline but opt out
    // of every book-only surface: reader, library, DRM, recommendations, chain metadata.
    productType?: BookProductType
    maxQuantityPerOrder?: number
    hideDownload: boolean
    hideAudio: boolean
    isAudioPlusReadingOnly?: boolean
    hideUpsell: boolean
    enableCustomMessagePage: boolean
    name: string
    alternativeHeadline?: string
    isbn?: string
    datePublished?: string
    description: string
    descriptionFull?: string
    // Optional per-locale copy; the plain strings above stay the fallback.
    nameByLocale?: BookLocalizedCopy
    descriptionByLocale?: BookLocalizedCopy
    descriptionFullByLocale?: BookLocalizedCopy
    descriptionSummary?: string
    reviewTitle?: string
    reviewURL?: string
    author: BookEntity
    genre?: string
    keywords?: string[]
    // HTTPS URL of the original cover; `thumbnails` are resized copies of it.
    productImageUrl?: string
    thumbnails?: {
      small: { url: string, width: number }
      medium: { url: string, width: number }
    }
    usageInfo: string
    tableOfContents?: string
    previewContent?: string
    recommendedClassIds?: string[]
    promotionalImages?: string[]
    promotionalVideos?: string[]
    plusPromoEnabled?: boolean
    plusPromoPeriod?: LikerPlusStatus
    isPlusReadingEnabled?: boolean
    isPreviewEnabled?: boolean
    previewPercentage?: number
    timestamp: number
  }

  interface CartItem {
    nftClassId: string
    priceIndex: number
    customPrice?: number
    quantity?: number
  }
}

export {}
