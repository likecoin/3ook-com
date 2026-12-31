<template>
  <div class="relative">
    <!-- Alerts section, don't put them in <main/> -->
    <section
      v-if="isChristmasCampaignBannerVisible || isChristmasCampaignSlotReserved || isStoreIntroBannerVisible || isLibraryIntroBannerVisible || isAffiliateCTAVisible || isWelcomeBannerVisible"
      class="section-container flex flex-col gap-2"
    >
      <ChristmasCampaignBanner
        v-if="isChristmasCampaignBannerVisible"
        :key="upsellSource"
        :source="upsellSource"
      />
      <div
        v-else-if="isChristmasCampaignSlotReserved"
        :class="['rounded-xl bg-skeleton', CHRISTMAS_CAMPAIGN_BANNER_HEIGHT_CLASS]"
        aria-hidden="true"
      />

      <StoreIntroBanner v-if="isStoreIntroBannerVisible" />

      <LibraryIntroBanner v-if="isLibraryIntroBannerVisible" />

      <StoreAffiliateCTABanner
        v-if="isAffiliateCTAVisible"
        :display-name="profileDisplayName"
        :avatar-src="profileAvatarSrc"
        :subscribe-route="affiliateSubscribeRoute"
      />

      <PlusWelcomeBanner
        v-if="isWelcomeBannerVisible"
        :description="welcomeBannerDescription"
        @dismiss="handleWelcomeBannerDismiss"
      />
    </section>

    <!--
    Desktop top-aligns the avatar so a long description can't drift it below the name;
    phone keeps only the name beside it and wraps the description below.
    -->
    <header
      v-if="storeEntity"
      :class="[
        'section-container',
        'grid grid-cols-[auto_1fr] items-center tablet:items-start',
        'gap-x-4 tablet:gap-x-9',
        'tablet:grid-rows-[auto_1fr]',
        'pt-6 pb-1 tablet:pb-8',
      ]"
    >
      <UAvatar
        :src="storeEntity.avatarSrc"
        :alt="storeEntity.displayName"
        icon="i-material-symbols-person-2-rounded"
        :ui="{ root: 'size-21 tablet:size-28 laptop:size-32 text-5xl laptop:text-6xl border-2 border-theme-black dark:border-muted tablet:row-span-2' }"
      />
      <h1
        :class="[
          'min-w-0 text-4xl tablet:text-5xl laptop:text-[3.5rem] text-highlighted font-black leading-tight wrap-anywhere',
          accountDescriptionSegments.length ? 'tablet:pt-3.5' : 'tablet:row-span-2 tablet:self-center',
        ]"
        v-text="storeEntity.displayName"
      />
      <ExpandableContent
        v-if="accountDescriptionSegments.length"
        class="col-span-full tablet:col-span-1 tablet:col-start-2 mt-3.5 tablet:mt-1.5 max-w-155"
      >
        <p class="text-muted tablet:text-lg whitespace-pre-line wrap-anywhere">
          <template
            v-for="(segment, index) in accountDescriptionSegments"
            :key="index"
          >
            <a
              v-if="segment.href"
              class="underline hover:text-highlighted"
              :href="segment.href"
              target="_blank"
              rel="nofollow ugc noopener noreferrer"
              v-text="segment.text"
            />
            <span
              v-else
              v-text="segment.text"
            />
          </template>
        </p>
      </ExpandableContent>
    </header>

    <!--
    Affiliate publisher drill-down: header chrome, not a grid section.
    The affiliate view loads only each publisher's first page,
    so link to each publisher's full listing.
    -->
    <section
      v-if="affiliateLikerId && affiliatePublishers.length"
      class="flex flex-col items-center w-full mt-6 pb-6"
    >
      <h2
        class="mb-2 text-xl text-highlighted font-bold"
        v-text="$t('store_affiliate_publishers_label')"
      />

      <ul class="flex flex-wrap gap-2">
        <li
          v-for="publisher in affiliatePublishers"
          :key="publisher.wallet"
        >
          <PillButton
            :label="publisher.name"
            :to="getAffiliatePublisherRoute(publisher)"
          />
        </li>
      </ul>
    </section>

    <main class="section-container flex flex-col items-center grow pt-6 pb-16">
      <section
        v-if="isLibraryChartTag"
        class="w-full mb-6 self-start text-left"
      >
        <div class="flex flex-wrap max-phone:flex-col justify-between items-end max-phone:items-center gap-3">
          <div>
            <h1 class="text-5xl laptop:text-6xl max-phone:text-center font-bold leading-none tracking-tight">
              <span
                aria-hidden="true"
                class="text-highlighted"
                v-text="'TOP'"
              />
              <span
                aria-hidden="true"
                class="text-theme-cyan"
                v-text="LIBRARY_CHART_SIZE"
              />
              <span
                class="sr-only"
                v-text="tagName"
              />
            </h1>
            <p class="flex items-center gap-2 mt-2 text-toned font-medium">
              <AppLogo
                role="img"
                aria-label="3ook.com"
                :is-icon="false"
                :is-padded="false"
                :height="14"
              />
              <i18n-t
                keypath="library_chart_caption"
                tag="span"
                class="flex items-center gap-0.5 leading-none"
              >
                <template #libraryGraphic>
                  <component
                    :is="libraryLabelGraphic"
                    v-if="libraryLabelGraphic"
                    role="img"
                    aria-label="圖書館"
                    class="inline-block align-[-0.1em]"
                    style="width: auto; height: 1em; margin: 0;"
                  />
                </template>
              </i18n-t>
            </p>
          </div>
          <span
            class="shrink-0 px-3 py-1.5 rounded-full bg-theme-cyan/15 text-theme-cyan text-xs laptop:text-sm font-medium"
            v-text="$t('library_chart_card_subtitle', { month: chartMonthLabel })"
          />
        </div>

        <div
          v-if="chartDescription"
          class="mt-3"
        >
          <ExpandableContent>
            <p
              class="text-muted whitespace-pre-line"
              v-text="chartDescription"
            />
          </ExpandableContent>
        </div>
      </section>

      <section
        v-if="entity && entityDescription"
        class="w-full mb-8 self-start text-left"
      >
        <h2
          class="text-2xl font-bold text-highlighted mb-2"
          v-text="entity.name"
        />
        <ExpandableContent>
          <p
            class="text-muted whitespace-pre-line"
            v-text="entityDescription"
          />
        </ExpandableContent>
      </section>

      <StoreCategoryChips
        v-if="activeCategoryGroup && !isSearchMode"
        :group="activeCategoryGroup"
        :shelves="activeCategoryShelves"
        :active-tag-id="tagId"
        :listing-route-name="listingRouteName"
        class="w-full mb-6"
      />

      <BookstoreChartSkeleton v-if="storeListStatus === 'loading' && isLibraryChartTag" />
      <BookstoreGridSkeleton v-else-if="storeListStatus === 'loading'" />

      <StoreListStatus
        v-else-if="visibleListStatus"
        :status="visibleListStatus"
        :route-name="listingRouteName"
        @contact-click="handleContactUsClick"
      />

      <p
        v-if="isForYouFallbackHintVisible"
        class="w-full mb-6 text-sm text-muted text-center"
        v-text="$t('store_for_you_fallback_hint')"
      />

      <h2
        v-if="affiliateLikerId && itemsCount > 0"
        class="mb-6 text-xl text-highlighted font-bold"
        v-text="$t('store_affiliate_books_label')"
      />

      <ol
        v-if="isLibraryChartTag && itemsCount > 0"
        :class="LIBRARY_CHART_LIST_CLASS"
      >
        <BookstoreItem
          v-for="(item, index) in chartItems"
          :id="item.classId"
          :key="`${tagId}-${item.classId}`"
          variant="chart"
          :rank="index + 1"
          :nft-class-id="item.classId"
          :book-name="item.title"
          :book-cover-src="item.imageUrl"
          :lazy="index >= CHART_EAGER_ITEM_COUNT"
          :priority="index < CHART_EAGER_ITEM_COUNT"
          :ll-medium="itemLLMedium"
          :is-library="isLibraryTab"
          :tag="tagId"
          :ll-source="GRID_LL_SOURCE"
          :is-plus-discount-hidden="isPlusDiscountHidden"
          @open="handleBookstoreItemOpen($event, index)"
          @visible="handleBookstoreItemVisible"
        />
      </ol>

      <ul
        v-else-if="itemsCount > 0 || isGiftPlusCardVisible"
        :class="[
          ...gridClasses,

          'w-full',
        ]"
      >
        <BookstoreItem
          v-for="(item, index) in products.items"
          :id="item.classId"
          :key="`${tagId}-${isSearchMode ? searchQuery : ''}-${item.classId}`"
          :class="[getGridItemClassesByIndex(index), getGridItemEnterClass(item.classId)]"
          :style="getGridItemEnterStyle(index)"
          :nft-class-id="item.classId"
          :book-name="item.title"
          :book-cover-src="item.imageUrl"
          :price="item.minPrice"
          :price-override="item.minPriceInDecimalByCurrency"
          :like-rank="item.likeRank ?? 0"
          :lazy="index >= columnMax"
          :priority="index < columnMax"
          :ll-medium="itemLLMedium"
          :should-show-plus-reading-icon="!isLibraryTab"
          :is-library="isLibraryTab && !getIsStoreBookInLibrary(item)"
          :is-link-disabled="getIsStoreBookLinkDisabled(item)"
          :tag="tagId"
          :ll-source="GRID_LL_SOURCE"
          :is-plus-discount-hidden="isPlusDiscountHidden"
          @open="handleBookstoreItemOpen($event, index)"
          @visible="handleBookstoreItemVisible"
        />
        <template v-if="isGiftPlusCardVisible">
          <GiftPlusStoreCard
            v-for="option in GIFT_PLUS_OPTIONS"
            :key="`${option.period}-${option.quantity}`"
            :period="option.period"
            :quantity="option.quantity"
            :ll-medium="itemLLMedium"
          />
        </template>
      </ul>

      <footer
        v-if="isLibraryChartTag && itemsCount > 0"
        class="flex items-center gap-2 mt-8"
      >
        <SocialShareButtons
          :buttons="chartShareButtons"
          @select="handleChartShareClick"
        />
      </footer>

      <div
        v-if="hasMoreItems && (itemsCount > 0 || isGiftTag || hasMoreAfterEmptySearch)"
        ref="infiniteScrollDetector"
        class="flex justify-center py-48"
      >
        <UIcon
          v-if="isLoadingMore"
          class="animate-spin"
          name="material-symbols-progress-activity"
          size="48"
        />
        <UButton
          v-else-if="isAutoLoadPaused"
          :label="$t('store_load_more_button')"
          variant="outline"
          @click="loadMoreItems"
        />
      </div>

      <!-- An app reader without the store is pointed to the full catalogue as plain text. -->
      <p
        v-if="!isStoreVisibleInApp && !isSearchMode && itemsCount > 0 && !hasMoreItems"
        class="w-full text-center text-sm text-muted py-8"
        v-text="$t('store_list_end_more_books_text')"
      />

      <OwnerWalletPlusCTA
        v-if="isOwnerWalletPlusCTAVisible"
        :is-library="isLibraryTab"
        @dismiss="isOwnerWalletPlusCTADismissed = true"
      />
    </main>
  </div>
</template>

<script setup lang="ts">
import { FetchError } from 'ofetch'

import { LOGGED_IMPRESSION_COUNT, isBookstoreBuiltInListType } from '~~/shared/utils/bookstore'
import { getStorePublisherRouteName } from '~~/shared/constants/store-routes'
import { formatLikerIdHandle, parseLikerIdHandle } from '~~/shared/utils/liker-id'
import { getStoreTagIdFromRoute } from '~/composables/use-store-tags'
import { getIsGiftTagId } from '~/utils/gift-tag'
import { getIsLibraryChartTagId } from '~/utils/library-chart'

// Per-tag, so not a static `colorMode`: this page also serves /store.
definePageMeta({
  middleware: [
    (to) => {
      if (getIsLibraryChartTagId(getStoreTagIdFromRoute(to))) to.meta.colorMode = 'dark'
    },
  ],
})

const nuxtApp = useNuxtApp()
const { t: $t, locale } = useI18n()
const localeRoute = useLocaleRoute()
const route = useRoute()
const getRouteBaseNameString = useRouteBaseNameString()
// /store and /library share this file; the route name selects the mode. Each
// tab also has a publisher variant (store-userId / library-userId) rendering
// the same grid scoped to one profile, so match on the prefix.
const routeName = computed(() => getRouteBaseNameString() || 'store')
const isLibraryTab = computed(() => routeName.value.startsWith('library'))
// Navigations that mean "the plain listing" — tag routes, tab redirects, the
// close button's destination — target the tab, never the publisher variant.
const listingRouteName = computed(() => (isLibraryTab.value ? 'library' : 'store'))
const getRouteQuery = useRouteQuery()
const runtimeConfig = useRuntimeConfig()
const bookstoreStore = useBookstoreStore()
const { user } = useUserSession()
const walletAddress = computed(() => user.value?.evmWallet?.toLowerCase())
const queryCache = useQueryCache()
const isRevalidatingNFTClassMetadata = useIsRevalidatingNFTClassMetadata()
const infiniteScrollDetectorElement = useTemplateRef<HTMLLIElement>('infiniteScrollDetector')
const shouldLoadMore = useElementVisibility(infiniteScrollDetectorElement)
const { handleError } = useErrorHandler()
const storePageState = useStorePageState(listingRouteName)
const isOnline = useOnline()
const isAdultContentEnabled = useAdultContentSetting()
// Only the compliance gate hides a listing; merch that does not ship here stays
// browsable, and its product page explains why it cannot be bought.
const { getIsRegionRestricted } = useBookRegionGate()
const { isApp } = useAppDetection()
const { isStoreVisibleInApp, fetchIsStoreVisibleInApp } = useStoreInAppExperiment()
const openStoreBookAppNotice = useStoreBookAppNotice()
const intercom = useIntercom()
// Effective Plus (canonical flag OR optimistic device-store entitlement) so a
// just-subscribed member isn't briefly treated as non-Plus before the webhook lands.
const { isPlusOrDevicePlus } = useDevicePlusEntitlement()

// Search-ish query params, resolved profiles, and the derived search-mode
// context are shared with the tags header in the store.vue parent route.
const {
  querySearchTerm,
  queryAuthorName,
  queryPublisherName,
  queryOwnerWallet,
  queryGenre,
  queryKeyword,
  queryYear,
  queryAffiliate,
  routeUserId,
  profileDisplayName,
  profileAvatarSrc,
  isProfileNotFound,
  isProfileListingEmpty,
  affiliateLikerId,
  ownerWallet,
  ownerWalletInfo,
  affiliateConfig,
  affiliateHasVoices,
  canonicalProfileLikerId,
  searchQuery,
  isSearchMode,
  storeEntity,
  searchModeContext,
} = await useStoreSearchMode()

// Books opened from a storefront carry it as their referrer, so the book page withholds
// the Plus discount unless that publisher opted in. A config never loaded counts as no.
const isStorefront = computed(() => !!(routeUserId.value || queryAffiliate.value || queryOwnerWallet.value))
// An explicit `from` survives into the book page, so it outranks the storefront itself.
const storefrontReferrerLikerId = computed(() => {
  if (!isStorefront.value) return ''
  const from = getRouteQuery('from')
  if (from) return parseLikerIdHandle(from) || ''
  return routeUserId.value || queryAffiliate.value
})
// Undefined off a storefront, leaving each card to its own referral check.
const isPlusDiscountHidden = computed(() => {
  if (!isStorefront.value) return undefined
  if (checkIsFromLikerLand(getRouteQuery('from'))) return false
  const likerId = storefrontReferrerLikerId.value
  // An owner_wallet listing names no referrer and its book links carry none, so checkout keeps
  // the discount; a `from` that is no handle still withholds it.
  if (!likerId) return !!getRouteQuery('from')
  return !getAffiliateStoreConfigByLikerIdFromCache(queryCache, likerId)?.isPlusDiscountAllowed
})
if (import.meta.client) {
  watch(storefrontReferrerLikerId, (likerId) => {
    prefetchAffiliateStoreConfig(queryCache, likerId)
  }, { immediate: true })
}

// Set by the post-purchase redirect (plus/success) to greet a just-subscribed member.
const queryWelcome = computed(() => getRouteQuery('welcome', ''))

// Publisher drill-down links rendered as header chrome — the affiliate view only
// loads each publisher's first page, so these point at the full list.
const affiliatePublisherWallets = computed(() =>
  (affiliateConfig.value?.active ? affiliateConfig.value.affiliatePublisherWallets : []))
const { publishers: affiliatePublishers } = useAffiliatePublishers(affiliatePublisherWallets)
const { getPublisherStoreRoute } = usePublisherStoreRoute()
function getAffiliatePublisherRoute(publisher: typeof affiliatePublishers.value[number]) {
  return getPublisherStoreRoute({
    ...publisher,
    listingRouteName: listingRouteName.value,
    // Entering another publisher's page would otherwise drop this affiliate as the referrer.
    referrer: routeUserId.value ? formatLikerIdHandle(routeUserId.value) : undefined,
  })
}
// Gate on a real voice so we never promise narration the affiliate doesn't offer.
const isAffiliateCTAVisible = computed(() =>
  !!affiliateLikerId.value && !isPlusOrDevicePlus.value && affiliateHasVoices.value,
)
const affiliateSubscribeRoute = computed(() => localeRoute({
  name: 'member',
  query: { from: formatLikerIdHandle(affiliateLikerId.value), ll_medium: 'affiliate-store' },
}))

// Only greet actual members, so a shared/bookmarked `welcome` link can't surface
// the banner for non-subscribers.
const isWelcomeBannerVisible = computed(() => queryWelcome.value === '1' && isPlusOrDevicePlus.value)
const welcomeBannerDescription = computed(() =>
  affiliateLikerId.value && affiliateHasVoices.value
    ? $t('plus_welcome_banner_affiliate_description', { name: profileDisplayName.value })
    : $t('plus_welcome_banner_description'),
)
function handleWelcomeBannerDismiss() {
  const { welcome: _welcome, ...query } = route.query
  navigateTo(
    localeRoute({
      name: routeName.value,
      params: route.params,
      query,
    }),
    { replace: true },
  )
}

// Greet a visitor on the store landing. Gate on mount and the persisted
// dismiss, and skip tag deep-links since those are category pages. The banner
// also self-hides until its experiment flag resolves.
const { isDismissed: isStoreIntroBannerDismissed } = useStoreIntroBanner()
const isMounted = useMounted()
const isStoreIntroBannerVisible = computed(() =>
  isMounted.value
  && !isIntroBannerSuppressed.value
  && !isStoreIntroBannerDismissed.value
  && !isApp.value
  && !isLibraryTab.value
  && !isSearchMode.value
  && !isWelcomeBannerVisible.value
  && !isPlusOrDevicePlus.value
  && !getStoreTagIdFromRoute(route),
)

// A publisher's owner_wallet listing is often a first landing, e.g. from a shared link or ad,
// so keep the Plus upsell in reach while scrolling.
// Only our own links (`from=liker_land`) show it, so a publisher's storefront stays theirs by default.
// Dismissal lasts for the tab session, so a later visit through another link still sees it.
const isOwnerWalletPlusCTADismissed = useSessionStorage('3ook_owner_wallet_plus_cta_dismissed', false)
const isOwnerWalletPlusCTAVisible = computed(() =>
  isMounted.value
  && !isOwnerWalletPlusCTADismissed.value
  && !!ownerWallet.value
  && checkIsFromLikerLand(getRouteQuery('from'))
  && !isApp.value
  && !isPlusOrDevicePlus.value
  && !isWelcomeBannerVisible.value,
)

// The chart is its own landing page with its own heading,
// so the library's standing intro banner would just push it below the fold.
// The banner renders nothing before mount anyway; gating here too lets it wait on the campaign banner's call.
const isLibraryIntroBannerVisible = computed(() => (
  isMounted.value
  && !isIntroBannerSuppressed.value
  && isLibraryTab.value
  && !isSearchMode.value
  && !entity.value
  && !isLibraryChartTag.value
))

const upsellSource = computed(() => (isLibraryTab.value ? 'library' : 'store'))
// Gated on mount, so the time window is read off the reader's clock rather than a server render's;
// the clock ticks so a tab left open across either edge of the window follows it.
// A storefront stays the publisher's, and the chart keeps its own landing above the fold.
const now = useNow({ interval: 60_000 })
// /member reads any `from` as an affiliate, bare or `@`, and may drop the web trial for it,
// so wait for that affiliate's config; a failed lookup leaves the trial alone there too.
// In the app the store's intro offer applies instead.
const trialAffiliateFrom = computed(() => {
  const from = getRouteQuery('from')
  if (isApp.value || !from || checkIsFromLikerLand(from)) return undefined
  return formatLikerIdHandle(from)
})
const { settledConfig: trialAffiliateConfig } = useAffiliateConfig(trialAffiliateFrom)
const { canStartSubscribeFlow } = useNativeIAP()
const isChristmasCampaignBannerPlaceable = computed(() => (
  !isSearchMode.value
  && !isStorefront.value
  && !isLibraryChartTag.value
  && !isWelcomeBannerVisible.value
))
const christmasCampaignBannerState = computed(() => {
  if (!isMounted.value || !isChristmasCampaignBannerPlaceable.value) return 'hidden'
  return getChristmasCampaignBannerState({
    canStartSubscribeFlow: canStartSubscribeFlow.value,
    isPlus: isPlusOrDevicePlus.value,
    isExpiredLikerPlus: !!user.value?.isExpiredLikerPlus,
    isAffiliateConfigLoading: trialAffiliateConfig.value === undefined,
    isAffiliateGiftOnTrialDisabled: (
      trialAffiliateConfig.value?.active === true
      && trialAffiliateConfig.value.giftOnTrial === false
      && !!trialAffiliateConfig.value.giftBooks?.length
    ),
    now: now.value.getTime(),
  })
})
const isChristmasCampaignBannerVisible = computed(() => christmasCampaignBannerState.value === 'shown')
// The server holds the banner's place when it may well show, so mounting it pushes nothing down.
// The slot is an empty skeleton, so no banner reaches the HTML,
// and useState hands the server's call to hydration so both render the same slot.
const christmasCampaignSlotHint = useState('christmas-campaign-slot-hint', () => getChristmasCampaignBannerState({
  canStartSubscribeFlow: true,
  isPlus: !!user.value?.isLikerPlus,
  isExpiredLikerPlus: !!user.value?.isExpiredLikerPlus,
}) !== 'hidden')
const isChristmasCampaignSlotReserved = computed(() => getIsChristmasCampaignSlotReserved({
  isMounted: isMounted.value,
  isPlaceable: isChristmasCampaignBannerPlaceable.value,
  hasServerHint: christmasCampaignSlotHint.value,
  hasAffiliateFrom: !!trialAffiliateFrom.value,
}))
const isIntroBannerSuppressed = computed(() => getIsIntroBannerSuppressed(christmasCampaignBannerState.value))
const sharedIntroBannerSuppressed = useIsIntroBannerSuppressed()
watchImmediate(isIntroBannerSuppressed, (value) => {
  sharedIntroBannerSuppressed.value = value
})
onBeforeUnmount(() => {
  sharedIntroBannerSuppressed.value = false
})

const {
  STAKING_TAG_DEFAULT,
  tagId,
  isDefaultTagId,
  isStakingTagId,
  isForYouTagId,
  isForYouStakingLifted,
  isPreRankedTagId,
  getIsLocalHistoriesTagId,
  normalizedLocale,
  activeCMSTag,
  activeCategoryTag,
  activeCategoryGroup,
  activeCategoryShelves,
  isStoreCategoryEnabled,
  mapTagIdToAPIStakingSortValue,
  tagName,
} = useStoreTags({ routeName: listingRouteName, isLibraryTab })

// The monthly chart is an ordinary CMS tag,
// whose Airtable book order is the rank — the layout switch is all the id buys.
const isLibraryChartTag = computed(() => isLibraryTab.value && getIsLibraryChartTagId(tagId.value))
// Plus gifting checks out through its own Stripe flow, not the cart, so each gift
// period rides on the gift tag as a card. Web only: /gift/plus bounces app users to the store.
const isGiftTag = computed(() => !isLibraryTab.value && !isSearchMode.value && getIsGiftTagId(tagId.value))
// The cards render even when region filtering empties the product list,
// so the gift tag keeps paging through filtered-out pages to reach the end.
const isGiftPlusCardVisible = computed(() => !isApp.value && isGiftTag.value && !hasMoreItems.value)
// The header shows the editor's copy verbatim;
// `tagDescription` falls back to boilerplate
// that reads fine in meta and badly on the page.
const chartDescription = computed(() => activeCMSTag.value?.description[normalizedLocale.value] || '')

const chartMonthLabel = computed(() => formatLibraryChartMonthLabel(tagId.value, locale.value))

// The tab bar's drawn label, reused so the two spell 圖書館 the same way.
const { getLabelGraphic } = useGraphicLabel()
const libraryLabelGraphic = computed(() => getLabelGraphic('library'))

// The banner and the two rows of cards: on a tablet up that is what sits above the fold,
// and on a phone roughly its first screen.
// The rest wait for the impression observer like any grid item.
const CHART_EAGER_ITEM_COUNT = LIBRARY_CHART_HIGHLIGHT_SIZE + LIBRARY_CHART_PAIR_SIZE

const {
  socialButtons: chartShareButtons,
  handleSocialButtonClick: handleChartShareClick,
} = useSocialShare({
  getShareURL: (utmSource) => {
    const url = new URL(canonicalURL.value)
    url.searchParams.set('utm_source', utmSource)
    url.searchParams.set('utm_medium', 'social')
    // One campaign per month, so a share of August's chart is countable
    // apart from September's, not pooled under a single evergreen name.
    const month = getLibraryChartMonthFromTagId(tagId.value)
    url.searchParams.set('utm_campaign', month ? `library-chart-${month}` : 'library-chart')
    return url.toString()
  },
  shareText: computed(() => $t('library_chart_share_text', { title: tagName.value })),
  logEventItemId: tagId,
})

// The gradient lives on <body> so it sits behind the header too,
// not just the page content.
// See the `body.library-chart` rule in this file's <style> block.
useHead(() => ({
  bodyAttrs: { class: isLibraryChartTag.value ? 'library-chart' : '' },
}))

// Shared deep-link classification: the built-in guard list,
// the CMS tag fetch (which also fills the cache so tag meta can server-render),
// and 404 tolerance live here; the two callers below keep their own navigation and error policy.
async function classifyTagDeepLink(): Promise<'local-histories' | 'skip' | 'valid' | 'invalid'> {
  // Classify the raw route tag; the resolved tagId is coerced to the default for invalid tags,
  // which would read as 'skip' and leave a stale URL.
  const rawTagId = getStoreTagIdFromRoute(route)
  if (getIsLocalHistoriesTagId(rawTagId)) return 'local-histories'
  if (!rawTagId) return 'skip'

  // Class ids never reach the listing route; anything 0x-ish is not a tag.
  if (getHasEVMAddressPrefix(rawTagId)) return 'invalid'

  // A tag the tab coerced away (e.g. a cross-tab link) is invalid.
  if (rawTagId !== tagId.value) return 'invalid'

  if (
    isDefaultTagId.value
    || isStakingTagId.value
    || isForYouTagId.value
    || activeCategoryTag.value
    || isBookstoreBuiltInListType(rawTagId)
  ) return 'skip'

  try {
    const tag = await fetchBookstoreCMSTagThroughCache(queryCache, rawTagId)
    if (!tag) return 'invalid'
    // The record settles cross-tab validity before the tags list arrives.
    return (isLibraryTab.value ? tag.isForLibrary : tag.isForStore) ? 'valid' : 'invalid'
  }
  catch (error) {
    // 404 is the expected miss for an unknown tag id.
    if (error instanceof FetchError && error.statusCode === 404) return 'invalid'
    throw error
  }
}

// Redirects an invalid deep link away: local-histories to its page ('navigated'),
// an unknown tag to the default listing ('stripped').
async function redirectTagDeepLink(result: Awaited<ReturnType<typeof classifyTagDeepLink>>): Promise<'navigated' | 'stripped' | 'none'> {
  if (result === 'local-histories') {
    await navigateTo(localeRoute({ name: 'local-histories' }), { replace: true })
    return 'navigated'
  }
  if (result === 'invalid') {
    const { tag: _tag, ...query } = route.query
    await navigateTo(localeRoute({
      name: routeName.value,
      params: { ...route.params, tagId: '' },
      query,
    }), { replace: true })
    return 'stripped'
  }
  return 'none'
}

// SSR validation for tag deep links, filling the CMS tag cache for tag meta.
await callOnce(async () => {
  const result = await classifyTagDeepLink()
  // Restore Nuxt context lost across the await before calling navigateTo/localeRoute.
  await nuxtApp.runWithContext(() => redirectTagDeepLink(result))
})

// Mount-time validation for SPA entries the SSR-time callOnce no longer covers.
async function validateTagDeepLinkIfNeeded(): Promise<'navigated' | 'stripped' | 'none'> {
  let result: Awaited<ReturnType<typeof classifyTagDeepLink>>
  try {
    result = await classifyTagDeepLink()
  }
  catch (error) {
    // Keep the tag on non-404 failures; the items fetch surfaces the error.
    console.warn('[store] Failed to validate tag deep link:', error)
    return 'none'
  }
  return redirectTagDeepLink(result)
}

const pageTitle = computed(() => isLibraryTab.value ? $t('library_tab_title') : $t('store_page_title'))
const pageDescription = computed(() => isLibraryTab.value ? $t('library_tab_description') : $t('store_page_description'))

const tagDescription = computed(() => {
  if (publisherPageTitle.value) return publisherPageTitle.value
  if (storeDescription.value) return storeDescription.value
  if (searchModeContext.value) return searchModeContext.value.description
  if (!isStakingTagId.value) {
    const cmsDescription = activeCMSTag.value?.description[normalizedLocale.value]
    if (cmsDescription) return cmsDescription
  }
  if (activeCategoryTag.value) return $t('store_category_page_description', { category: tagName.value })
  if (tagName.value) {
    return $t(isLibraryTab.value ? 'library_page_tag_description' : 'store_page_tag_description', { tag: tagName.value })
  }
  return pageDescription.value
})

const canonicalURL = computed(() => {
  const baseURL = runtimeConfig.public.baseURL

  // `?affiliate=` and `?owner_wallet=` keep serving 200s, but /store/@<id> is
  // the one indexed URL for a profile, so they canonicalize to it whenever the
  // Liker ID resolves. A wallet without one has nothing to point at.
  if (canonicalProfileLikerId.value) {
    const publisherPath = localeRoute({
      name: getStorePublisherRouteName(listingRouteName.value),
      params: { userId: canonicalProfileLikerId.value },
    })?.path
    if (publisherPath) return `${baseURL}${publisherPath}`
  }

  // The tag rides in the path (/store/<tagId>), so it needs no canonical param.
  const path = route.path

  const canonicalParams = new URLSearchParams()

  if (querySearchTerm.value) {
    canonicalParams.set('q', querySearchTerm.value)
  }
  if (queryAuthorName.value) {
    canonicalParams.set('author', queryAuthorName.value)
  }
  if (queryPublisherName.value) {
    canonicalParams.set('publisher', queryPublisherName.value)
  }
  if (queryOwnerWallet.value) {
    canonicalParams.set('owner_wallet', queryOwnerWallet.value)
  }
  if (queryGenre.value) {
    canonicalParams.set('genre', queryGenre.value)
  }
  if (queryKeyword.value) {
    canonicalParams.set('keyword', queryKeyword.value)
  }
  if (queryYear.value) {
    canonicalParams.set('year', queryYear.value)
  }
  if (queryAffiliate.value) {
    canonicalParams.set('affiliate', queryAffiliate.value)
  }

  const queryString = canonicalParams.toString()
  return `${baseURL}${path}${queryString ? `?${queryString}` : ''}`
})

// A publisher storefront's title doubles as its meta description, so a search
// result reads as the publisher's own pitch rather than a generic listing blurb.
const publisherPageTitle = computed(() => {
  if (isLibraryTab.value || !routeUserId.value || !storeEntity.value) return ''
  return getPublisherPageTitle({
    displayName: storeEntity.value.displayName,
    description: storeEntity.value.description,
    isCurated: storeEntity.value.isCurated,
    suffix: $t('store_publisher_page_title_suffix'),
  })
})

const ogTitle = computed(() => {
  if (publisherPageTitle.value) return publisherPageTitle.value
  if (searchModeContext.value) {
    return `${searchModeContext.value.titlePrefix}${searchModeContext.value.label} - ${pageTitle.value}`
  }
  // An entity listing isn't the tag's page, so don't borrow its name: a profile
  // that fails to resolve would otherwise be titled with the default tag.
  if (tagName.value && !isSearchMode.value) {
    return [tagName.value, pageTitle.value].join(' - ')
  }
  return pageTitle.value
})

const ogImage = computed(() => {
  // Surface the publisher's own avatar on their store link when one resolved,
  // whichever URL form named them.
  if (storeEntity.value?.avatarSrc) {
    return storeEntity.value.avatarSrc
  }
  return `${runtimeConfig.public.baseURL}/images/og/${listingRouteName.value}.jpg`
})

const searchResults = computed<BookstoreItemList | null>(() => {
  if (isSearchMode.value) {
    const searchResults = bookstoreStore.getBookstoreSearchResultsByQuery(searchQuery.value, isLibraryTab.value)
    return {
      items: searchResults.items.map(item => ({
        ...item,
        totalStaked: 0n,
        stakerCount: 0,
      })),
      isFetchingItems: searchResults.isFetchingItems,
      hasFetchedItems: searchResults.hasFetchedItems,
      nextItemsKey: searchResults.nextItemsKey,
    }
  }
  return null
})

const cmsProducts = computed<BookstoreItemList>(() => {
  const apiSortValue = mapTagIdToAPIStakingSortValue(STAKING_TAG_DEFAULT)
  const stakingItems = bookstoreStore.getStakingBooks(apiSortValue).items
  const stakingData = stakingItems.reduce((map, item) => {
    map[item.nftClassId.toLowerCase()] = {
      totalStaked: item.totalStaked,
      stakerCount: item.stakerCount,
      likeRank: item.likeRank,
    }
    return map
  }, {} as Record<string, { totalStaked: bigint, stakerCount: number, likeRank?: number }>)

  const listingProducts = bookstoreStore.getBookstoreCMSProductsByTagId(tagId.value, isLibraryTab.value)
  let items = listingProducts.items.map((item) => {
    const stakingInfo = stakingData[item.classId?.toLowerCase() || '']
    return {
      ...item,
      totalStaked: stakingInfo?.totalStaked ?? 0n,
      stakerCount: stakingInfo?.stakerCount ?? 0,
      // `likeRank` is a stake rank linking to the staking page, so it's meaningless on
      // the lists that arrive ranked by reading or sales and on the personalized feed —
      // suppress the badge rather than mislabel it.
      likeRank: (isPreRankedTagId.value || isForYouTagId.value) ? 0 : (stakingInfo?.likeRank ?? 0),
    }
  })

  // The feed arrives personalized-ranked, so lift staked books ahead of the rest
  // rather than re-sort by amount — each group keeps the server's order. Done here,
  // not in fetchTagItems, so a late-resolving staking fetch still reorders it.
  if (isForYouStakingLifted.value) {
    const stakedItems = items.filter(item => item.totalStaked > 0n)
    if (stakedItems.length && stakedItems.length < items.length) {
      items = [...stakedItems, ...items.filter(item => item.totalStaked <= 0n)]
    }
  }

  return {
    ...listingProducts,
    items,
  }
})

const isSearchResultEmpty = computed(() => (
  searchResults.value
  && searchResults.value.items.length === 0
  && searchResults.value.hasFetchedItems
  && !searchResults.value.nextItemsKey
))

function shouldFilterAdultOnly(bookstoreInfo: BookstoreInfo | null | undefined): boolean {
  return !isAdultContentEnabled.value && !!bookstoreInfo?.isAdultOnly
}

// Returns the source array when nothing was dropped. The For You gate below
// reads the query cache, so it re-runs on any cache write; a fresh array would
// then invalidate every downstream computed for an unchanged list.
function filterKeepingIdentity<T>(items: T[], getIsKept: (item: T) => boolean): T[] {
  const filtered = items.filter(getIsKept)
  return filtered.length === items.length ? items : filtered
}

// Library mode keeps only Plus-reading books. CMS/built-in listings carry the
// flag inline; staking/search items trust already-loaded BookstoreInfo, which
// the proactive revalidate in fetchTagItems self-heals if stale.
function getIsPlusReading(item: BookstoreItem): boolean {
  if (typeof item.isPlusReadingEnabled === 'boolean') return item.isPlusReadingEnabled
  const info = getBookstoreInfoByNFTClassIdFromCache(queryCache, item.classId || item.id || '')
  return !!info?.isPlusReadingEnabled
}

const baseProducts = computed<BookstoreItemList>(() => {
  if (searchResults.value && !isSearchResultEmpty.value) {
    const filtered = searchResults.value.items.filter((item) => {
      const bookstoreInfo = getBookstoreInfoByNFTClassIdFromCache(queryCache, item.classId || '')
      return !shouldFilterAdultOnly(bookstoreInfo)
        && !getIsRegionRestricted(item.restrictedTerritories ?? bookstoreInfo?.restrictedTerritories)
    })
    return {
      ...searchResults.value,
      items: filtered,
    }
  }

  // Return staking books when viewing staking tag
  if (isStakingTagId.value) {
    const apiSortValue = mapTagIdToAPIStakingSortValue(tagId.value)
    const staking = bookstoreStore.getStakingBooks(apiSortValue)
    const items: BookstoreItem[] = []
    staking.items.forEach((item) => {
      const bookInfo = getBookstoreInfoByNFTClassIdFromCache(queryCache, item.nftClassId)
      // The indexer ranks every book NFT on chain, listed here or not, so drop the
      // ones the bookstore does not list publicly.
      if (getIsBookDelistedFromCache(queryCache, item.nftClassId)) return
      if (shouldFilterAdultOnly(bookInfo)) return
      if (getIsRegionRestricted(bookInfo?.restrictedTerritories)) return
      items.push({
        id: item.nftClassId,
        classId: item.nftClassId,
        title: bookInfo?.name || '',
        imageUrl: bookInfo?.productImageUrl || '',
        minPrice: undefined,
        totalStaked: item.totalStaked,
        stakerCount: item.stakerCount,
        likeRank: item.likeRank,
      })
    })
    return {
      items,
      isFetchingItems: staking.isFetchingItems,
      hasFetchedItems: staking.hasFetchedItems,
      nextItemsKey: staking.nextItemsKey,
    }
  }

  let items = cmsProducts.value.items
  // Scoped to the feed: tag and category listings come from the bookstore API, which
  // already excludes hidden books and carries region flags inline, while the
  // Airtable-sourced feed carries neither — hence the cache fallback here.
  if (isForYouTagId.value) {
    items = filterKeepingIdentity(items, (item) => {
      const nftClassId = item.classId || item.id || ''
      const bookstoreInfo = getBookstoreInfoByNFTClassIdFromCache(queryCache, nftClassId)
      return !getIsBookDelistedFromCache(queryCache, nftClassId)
        && !getIsRegionRestricted(bookstoreInfo?.restrictedTerritories)
    })
  }
  // One pass: each extra filterKeepingIdentity still walks the list and allocates
  // a result before deciding nothing was dropped.
  items = filterKeepingIdentity(items, item => (
    (isAdultContentEnabled.value || !item.isAdultOnly)
    && !getIsRegionRestricted(item.restrictedTerritories)
  ))
  return items === cmsProducts.value.items ? cmsProducts.value : { ...cmsProducts.value, items }
})

// Coalesce to an empty list: at the async-setup mount/hydration boundary the
// upstream chain can briefly resolve undefined, which crashed the many reads
// funnelling through products.value (.items, .nextItemsKey, …).
const EMPTY_PRODUCTS: BookstoreItemList = {
  items: [],
  isFetchingItems: false,
  hasFetchedItems: false,
  nextItemsKey: undefined,
}

// Library text search lists store books too, after the Plus-reading ones.
const isLibraryTextSearch = computed(() => isLibraryTab.value && searchQuery.value.startsWith('q:'))

function getIsStoreBookInLibrary(item: BookstoreItem): boolean {
  return isLibraryTextSearch.value && !getIsPlusReading(item)
}

function getIsStoreBookLinkDisabled(item: BookstoreItem): boolean {
  return !isStoreVisibleInApp.value && getIsStoreBookInLibrary(item)
}

const products = computed<BookstoreItemList>(() => {
  const base = baseProducts.value ?? EMPTY_PRODUCTS
  if (!isLibraryTab.value || isLibraryTextSearch.value) return base
  return {
    ...base,
    items: base.items.filter(getIsPlusReading),
  }
})

const itemsCount = computed(() => products.value.items.length)
const chartItems = computed(() => products.value.items.slice(0, LIBRARY_CHART_SIZE))
// In library mode the staking gate hides candidates until their Plus flags are
// revalidated, so keep the skeleton up while that's in flight to avoid an
// empty-state flash on cold load. A never-fetched listing counts too: a switched-to
// tag has no bucket yet, and fetchTagItems awaits the tag lookup and staking fetch
// before isFetchingItems flips — leaving it blank, with no skeleton, until then.
const isLoadingInitialItems = computed(() => (
  itemsCount.value === 0
  && (
    products.value.isFetchingItems
    || !products.value.hasFetchedItems
    || (isLibraryTab.value && isRevalidatingNFTClassMetadata.value)
  )
))
// Hidden or filtered books can leave a search with nothing to show while more pages follow,
// so keep the load-more sentinel up instead of settling on no results.
const hasMoreAfterEmptySearch = computed(() => (
  itemsCount.value === 0
  && !!searchResults.value?.nextItemsKey
))
const hasMoreItems = computed(() => !!products.value.nextItemsKey || !!products.value.mayHaveMore || !products.value.hasFetchedItems)

// Order matters: the first matching status wins.
const storeListStatus = computed(() => {
  if (isProfileNotFound.value) return 'profile-not-found' as const
  // Ahead of the loading check: this profile has no listing to wait for.
  if (isProfileListingEmpty.value) return 'no-items' as const
  if (hasMoreAfterEmptySearch.value) return null
  if (isLoadingInitialItems.value) return 'loading' as const
  if (isSearchResultEmpty.value) return 'search-empty' as const
  if (
    itemsCount.value === 0
    && !products.value.isFetchingItems
    && products.value.hasFetchedItems
    && !isGiftPlusCardVisible.value
  ) return 'no-items' as const
  return null
})

// Split out rather than narrowed in the template, which StoreListStatus's prop
// union needs now that it no longer accepts 'loading'.
const visibleListStatus = computed(() =>
  storeListStatus.value === 'loading' ? null : storeListStatus.value)

// For You stays the signed-in default tag during a search, so gate on what is
// actually rendered: search results come from the search list, not the feed.
const isForYouFeedVisible = computed(() =>
  isForYouTagId.value && (!isSearchMode.value || isSearchResultEmpty.value),
)

// Tell a low-signal member why the personalized tab is showing the popular list.
// Requires items so the hint never renders above an error or empty state.
const isForYouFallbackHintVisible = computed(() =>
  isForYouFeedVisible.value
  && products.value.hasFetchedItems
  && itemsCount.value > 0
  && !bookstoreStore.getIsForYouPersonalized(isLibraryTab.value),
)

const itemsForStructuredData = computed(() => products.value.items.slice(0, Math.min(20, itemsCount.value)))
const structuredData = useStorePageStructuredData({
  items: itemsForStructuredData,
  canonicalURL,
  name: ogTitle,
  description: tagDescription,
})

const entity = computed(() => {
  if (queryAuthorName.value) return { type: 'Person' as const, name: queryAuthorName.value }
  if (queryPublisherName.value) return { type: 'Organization' as const, name: queryPublisherName.value }
  return null
})

function extractEntityDescription(metadataKey: 'author' | 'publisher'): string {
  for (const item of products.value.items) {
    if (!item.classId) continue
    const metadataValue = getNFTClassMetadataByIdFromCache(queryCache, item.classId)?.[metadataKey]
    if (metadataValue && typeof metadataValue === 'object') {
      const description = metadataValue.description?.trim()
      if (description) return description
    }
  }
  return ''
}

const entityDescription = computed(() => {
  if (queryAuthorName.value) return extractEntityDescription('author')
  if (queryPublisherName.value) return extractEntityDescription('publisher')
  return ''
})

// The account's own description introduces its storefront; an `?author=` or
// `?publisher=` filter describes that entity from book metadata instead.
const rawAccountDescription = computed(() => (entity.value ? '' : storeEntity.value?.description || ''))
const plainAccountDescription = computed(() => stripDescriptionLinks(rawAccountDescription.value))
const accountDescriptionSegments = computed<DescriptionSegment[]>(() => {
  if (!isApp.value) return parseDescriptionLinks(rawAccountDescription.value)
  return plainAccountDescription.value ? [{ text: plainAccountDescription.value }] : []
})
const storeDescription = computed(() => entityDescription.value || plainAccountDescription.value)

const structuredDataEntity = computed(() => {
  if (entity.value) return entity.value
  if (plainAccountDescription.value) return { type: 'Organization' as const, name: storeEntity.value?.displayName || '' }
  return null
})

const entityStructuredData = useEntityStructuredData({
  entity: structuredDataEntity,
  url: canonicalURL,
  description: () => storeDescription.value || searchModeContext.value?.description,
})

// Captured once, outside the reactive head callback: re-evaluating `ts` a minute later
// would patch the keyed link into a fresh 100-item request nothing consumes,
// since the store pins its own `ts` per tag (see fetchCMSProductsByTagId).
const initialListingPreloadHref = (!isStakingTagId.value && !isForYouTagId.value)
  ? getBookstoreCMSProductsPreloadHref(tagId.value, {
      ts: getTimestampRoundedToMinute(),
      isLibrary: isLibraryTab.value,
      isCategoryEnabled: isStoreCategoryEnabled.value,
    })
  : undefined

useHead(() => {
  const meta = []
  const script = []

  if (isSearchResultEmpty.value || isProfileNotFound.value) {
    meta.push({
      name: 'robots',
      content: 'noindex, nofollow',
    })
  }

  // Add og:title
  meta.push({
    property: 'og:title',
    content: ogTitle.value,
  })

  meta.push(
    {
      property: 'og:image',
      content: ogImage.value,
    },
    {
      name: 'twitter:image',
      content: ogImage.value,
    },
  )

  const description = tagDescription.value
  if (description) {
    meta.push(
      {
        name: 'description',
        content: description,
      },
      {
        property: 'og:description',
        content: description,
      },
    )
  }

  if (itemsCount.value > 0 && !isSearchResultEmpty.value) {
    script.push({
      type: 'application/ld+json' as const,
      innerHTML: JSON.stringify(structuredData.value),
    })

    if (entityStructuredData.value) {
      script.push({
        type: 'application/ld+json' as const,
        innerHTML: JSON.stringify(entityStructuredData.value),
      })
    }
  }

  const listingPreloadLinks = []
  if (isStakingTagId.value) {
    // Same-origin proxy preload: the staking listing now routes through our own
    // origin (/api/store/staking-books), so priming it is safe on iOS — the
    // cross-origin indexer hop happens server-side and can't poison WKWebView's
    // NSURLSession pool the way a direct cross-origin fetch could.
    listingPreloadLinks.push({
      rel: 'preload' as const,
      href: `/api/store/staking-books?sort_by=${mapTagIdToAPIStakingSortValue(tagId.value)}&sort_order=desc&limit=100`,
      as: 'fetch' as const,
      crossorigin: 'anonymous' as const,
      key: 'preload-staking-books',
    })
  }
  // The for-you feed is authed and `private, no-store`, so a preload can't be
  // reused by the page fetch and would only waste a request. The library scopes
  // its listing with `library=1`; preloading without it primes a different
  // response than the one the page goes on to fetch.
  else if (initialListingPreloadHref) {
    listingPreloadLinks.push({
      rel: 'preload' as const,
      href: initialListingPreloadHref,
      as: 'fetch' as const,
      crossorigin: 'anonymous' as const,
      key: 'preload-store-products',
    })
  }
  const link = [
    {
      rel: 'canonical' as const,
      href: canonicalURL.value,
    },
    {
      rel: 'preload' as const,
      href: '/api/store/tags',
      as: 'fetch' as const,
      crossorigin: 'anonymous' as const,
      key: 'preload-store-tags',
    },
    ...listingPreloadLinks,
  ]

  return {
    title: ogTitle.value,
    // The publisher title already ends with the brand, so skip the app-wide suffix.
    ...(publisherPageTitle.value ? { titleTemplate: '%s' } : {}),
    meta,
    link,
    script,
  }
})

// Keyed on the resolved tag, not the raw query: logging in flips the store's
// default tab to For You without the URL changing, so watching the query alone
// would leave the listing on the previous tab's unfetched bucket.
const ownRouteName = routeName.value
watch(
  tagId,
  async () => {
    // /store and /library share this component, so the outgoing instance also
    // reacts to the incoming tab's default; that instance fetches on mount.
    if (routeName.value !== ownRouteName) return
    // Captured with the same intent as fetchTagItems' currentTagId: a mid-fetch
    // navigation would otherwise reset persisted state against the new tag.
    const hasTagInRoute = !!getStoreTagIdFromRoute(route)
    // Scroll to top before the fetch: a restored listing revalidates on the way
    // in, and awaiting that first would strand the reader mid-page meanwhile.
    // Restoring a saved position still waits, since it needs the list rendered.
    if (!isSearchMode.value && !hasTagInRoute) {
      storePageState.clear()
    }
    await fetchItems({ lazy: true })

    if (!isSearchMode.value) {
      storePageState.restoreScrollIfNeeded()
    }
  },
)

// The store drops the previous reader's feed on an account switch, leaving this
// page on an empty tab. Refetching here rather than in the store keeps the
// error modal and hasForYouFetchError with the surface that renders them.
watch(walletAddress, (wallet, previousWallet) => {
  if (routeName.value !== ownRouteName) return
  if (!previousWallet) return
  if (!isForYouTagId.value) return
  fetchItems({ isRefresh: true })
})

// Watch the resolved key, not the raw params: on the publisher route it only
// settles once the profile lookup returns, and a params-only watcher would
// leave that first listing latched on its skeleton.
watch(searchQuery, async () => {
  if (isSearchMode.value) {
    await fetchItems({ lazy: true })
  }
})

// Normalize a lowercased ?owner_wallet= to its checksummed form. Gated on the
// query being present: the publisher route derives its wallet from the profile
// and must not grow an owner_wallet param it never had.
watch(ownerWalletInfo, (info) => {
  if (!queryOwnerWallet.value) return
  if (info?.evmWallet && queryOwnerWallet.value.toLowerCase() !== info.evmWallet.toLowerCase()) {
    navigateTo(localeRoute({
      name: routeName.value,
      params: route.params,
      query: {
        ...route.query,
        owner_wallet: info.evmWallet,
      },
    }))
  }
})

const llMedium = computed(() => {
  if (isSearchResultEmpty.value) {
    return 'search-empty-recommendation'
  }
  if (isSearchMode.value) {
    return 'search-result'
  }
  if (isForYouTagId.value) {
    return 'for-you'
  }
  return undefined
})

// Tag attribution rides on the product link, so opening a book from a tag
// listing is what credits the tag; the default tab stays unattributed.
const itemLLMedium = computed(() =>
  llMedium.value || (isDefaultTagId.value ? undefined : `tag-${tagId.value}`))
// One value for the grid's links, its clicks and its impression, so the three
// cannot drift apart.
const GRID_LL_SOURCE = 'bookstore'

const hasForYouFetchError = ref(false)
// Held only by the first staking fetch: a refresh must not re-log the view.
const isAwaitingForYouStaking = ref(false)

function handleBookstoreItemOpen(classId: string, index: number) {
  const item = products.value.items[index]
  if (item && getIsStoreBookLinkDisabled(item)) openStoreBookAppNotice()

  // The click sits behind the same gate as the impression: a For You click has
  // no `*_books_view` to divide it by.
  if (isForYouFeedVisible.value) {
    useLogRecommendBookClick({
      nftClassId: classId,
      isPersonalized: bookstoreStore.getIsForYouPersonalized(isLibraryTab.value),
      llMedium: llMedium.value,
      llSource: GRID_LL_SOURCE,
      // The grid renders `products.items` in rank order, so the render index is
      // the served rank.
      rank: index,
      feedId: bookstoreStore.getForYouFeedId(isLibraryTab.value),
      feedServeId: loggedForYouFeedServeId.value,
      isLibrary: isLibraryTab.value,
    })
  }
  else {
    useLogBrowseBookClick({
      isLibrary: isLibraryTab.value,
      nftClassId: classId,
      rank: index,
      tag: tagId.value,
      llSource: GRID_LL_SOURCE,
    })
  }
}

// A view is the feed rendered with its data resolved, which a call to fetch it
// cannot define: fetchForYouProducts no-ops on a cache hit and on re-entry.
// The key carries ll_medium so the search-empty surface counts as its own view.
const forYouFeedViewKey = computed(() => {
  // Same reason as the tagId watcher: the outgoing instance of this shared page
  // also reacts to the incoming tab's default, and would log its view.
  if (routeName.value !== ownRouteName) return undefined
  if (!isForYouFeedVisible.value || !products.value.hasFetchedItems) return undefined
  // fetchForYouProducts marks hasFetched even when it throws, so a failed feed
  // would otherwise log a view and consume the one its retry should log.
  if (hasForYouFetchError.value) return undefined
  // The staking fetch is unawaited, so without this the view logs the pre-lift order.
  if (isAwaitingForYouStaking.value) return undefined
  // Wallet included so a switched-to reader's feed counts as their own view.
  return `${isLibraryTab.value ? 'library' : 'store'}:${llMedium.value}:${walletAddress.value}`
})

// The serve id as it was impressed, not as the store currently holds it: a
// refetch that keeps the ranking mints a new one without logging a new view, and
// a click carrying that one would join to an impression that was never sent.
const loggedForYouFeedServeId = ref<string>()

watch(forYouFeedViewKey, (key) => {
  if (!key) return
  loggedForYouFeedServeId.value = bookstoreStore.getForYouFeedServeId(isLibraryTab.value)
  useLogRecommendBooksView({
    eventName: isLibraryTab.value ? 'library_for_you_view' : 'store_for_you_view',
    llMedium: llMedium.value,
    llSource: GRID_LL_SOURCE,
    isPersonalized: bookstoreStore.getIsForYouPersonalized(isLibraryTab.value),
    isLibrary: isLibraryTab.value,
    bookCount: itemsCount.value,
    feedId: bookstoreStore.getForYouFeedId(isLibraryTab.value),
    feedServeId: loggedForYouFeedServeId.value,
    // Ranked ids, so a click joins back to the list it came from.
    nftClassIds: products.value.items.map(item => item.classId || item.id),
  })
}, { immediate: true })

// The browse grid's own denominator. The For You feed reports its whole ranked
// list in one `*_for_you_view`, so the two never both describe the same grid.
interface BookstoreGridImpressionContext {
  isLibrary: boolean
  tag: string
  searchQuery: string
  // Captured with the batch: a flush can land after the surface has changed,
  // and a medium read at flush time would relabel the list it described.
  llMedium: string | undefined
}

const bookstoreGridImpressions = createImpressionBuffer<BookstoreGridImpressionContext>({
  batchSize: LOGGED_IMPRESSION_COUNT,
  // Search results and each tag are separate lists, so a book seen in one is
  // still unseen in the next. JSON-encoded because a `:` in the reader's own
  // search text would otherwise merge two of those lists into one key.
  getContextKey: context => JSON.stringify([context.isLibrary, context.tag, context.searchQuery, context.llMedium]),
  onFlush: ({ nftClassIds, context, batchIndex }) => {
    useLogBrowseBooksView({
      isLibrary: context.isLibrary,
      llMedium: context.llMedium,
      llSource: GRID_LL_SOURCE,
      tag: context.tag,
      isSearch: !!context.searchQuery,
      batchIndex,
      nftClassIds,
    })
  },
})

function handleBookstoreItemVisible(classId: string) {
  if (isForYouFeedVisible.value) return
  bookstoreGridImpressions.add(classId, {
    isLibrary: isLibraryTab.value,
    tag: tagId.value,
    searchQuery: isSearchMode.value ? searchQuery.value : '',
    llMedium: llMedium.value,
  })
}

// A partial batch is still reach. onBeforeUnmount misses the ways a browse
// session usually ends, so pair it with the unload signals debounced-storage
// already relies on: pagehide for reload/close, visibilitychange for mobile.
onBeforeUnmount(() => bookstoreGridImpressions.flush())
if (import.meta.client) {
  useEventListener(window, 'pagehide', () => bookstoreGridImpressions.flush())
  useEventListener(document, 'visibilitychange', () => {
    if (document.visibilityState === 'hidden') bookstoreGridImpressions.flush()
  })
}

watch(walletAddress, () => {
  bookstoreGridImpressions.flush()
  bookstoreGridImpressions.reset()
})

const { gridClasses, getGridItemClassesByIndex, columnMax } = usePaginatedGrid({
  itemsCount,
  hasMore: hasMoreItems,
})

// Staggers the leading items only; the rest enter together. This is a flat count,
// not a row: columnMax is the widest breakpoint's column count, so on a narrow
// grid the cascade runs down several short rows.
const GRID_ENTER_STAGGER_MS = 40

// Items already on screen at hydration never animate: fading in the SSR'd paint
// would flash the grid and disturb this page's LCP. Filled in a hook registered
// after useMounted's own, so it is ready before the render that flag triggers.
const hydratedItemIds = new Set<string>()
onMounted(() => {
  products.value.items.forEach((item) => {
    if (item.classId) hydratedItemIds.add(item.classId)
  })
})

function getGridItemEnterClass(classId?: string) {
  return isMounted.value && !!classId && !hydratedItemIds.has(classId)
    ? 'book-grid-item-enter'
    : undefined
}

function getGridItemEnterStyle(index: number) {
  if (index >= columnMax.value) return undefined
  return { '--grid-enter-delay': `${index * GRID_ENTER_STAGGER_MS}ms` }
}

// Offered for any listing failure, not just a 500: a dropped connection surfaces
// as a `<no response>` with no status code, so a status-keyed retry can't reach
// the most common failure.
function getFetchItemsErrorActions(): ErrorHandlerAction[] {
  return [{
    label: $t('store_fetch_items_error_retry_button_label'),
    color: 'secondary',
    variant: 'subtle',
    onClick: handleFetchItemsErrorRetryButtonClick,
  }]
}

async function fetchTagItems({ isRefresh = false } = {}) {
  // The personalized feed is server-ranked and a single fixed page, so it skips
  // the batch re-sort below. It still needs the staking listing: cmsProducts lifts
  // staked books to the front of the feed, and without this they all read as 0n.
  if (isForYouTagId.value) {
    const stakingSortValue = mapTagIdToAPIStakingSortValue(STAKING_TAG_DEFAULT)
    // Page 1 only: fetchStakingBooks pages deeper whenever it still holds a cursor,
    // and page 2 onwards is served uncached for a lift the top page already covers.
    const shouldFetchStaking = isForYouStakingLifted.value
      && (isRefresh || !bookstoreStore.getStakingBooks(stakingSortValue).hasFetchedItems)
    if (shouldFetchStaking) {
      // Unawaited: the lift is applied reactively in cmsProducts, so making the
      // feed's own error and scroll restore wait on staking only costs latency.
      if (!isRefresh) isAwaitingForYouStaking.value = true
      bookstoreStore.fetchStakingBooks(stakingSortValue, { isRefresh, limit: 100 }).catch((error) => {
        // A missing staking listing only costs the lift, so let the feed render.
        console.warn('[store] Failed to fetch staking data for For You sorting:', error)
      }).finally(() => {
        isAwaitingForYouStaking.value = false
      })
    }
    // Report before rethrowing: the caller turns this into a generic listing
    // error, so the feed's own failure rate is otherwise invisible.
    try {
      await bookstoreStore.fetchForYouProducts({ isRefresh, isLibrary: isLibraryTab.value })
      hasForYouFetchError.value = false
    }
    catch (error) {
      hasForYouFetchError.value = true
      useLogRecommendFetchError(error, { isLibrary: isLibraryTab.value })
      throw error
    }
    return
  }

  // Captured together, since everything below runs after awaits and the outgoing
  // instance of this shared page sees the incoming tab's route. isPreRankedTagId is
  // tab-dependent, so a split read would sort a pre-ranked library list by staking.
  const currentTagId = tagId.value
  const currentIsLibrary = isLibraryTab.value
  const isPreRankedTag = isPreRankedTagId.value
  const apiSortValue = mapTagIdToAPIStakingSortValue(isStakingTagId.value ? currentTagId : STAKING_TAG_DEFAULT)

  if (isStakingTagId.value) {
    await bookstoreStore.fetchStakingBooks(apiSortValue, { isRefresh, limit: 100 })
    if (currentIsLibrary) {
      // Staking candidates are gated by getIsPlusReading before they render, so
      // they never trigger their own SWR refresh; nudge them so stale/missing
      // Plus flags self-correct and the gate reactively re-filters.
      revalidateNFTClassAggregatedMetadata(
        queryCache,
        bookstoreStore.getStakingBooks(apiSortValue).items.map(item => item.nftClassId),
      )
    }
    return
  }

  // Resolve the tag through the cache when state restore raced the parent's tags fetch,
  // so isConditionalTag below reflects this batch's tag; a miss keeps current behavior.
  let cmsTag = getBookstoreCMSTagByIdFromCache(queryCache, currentTagId)
  if (!cmsTag && !isPreRankedTag && !isBookstoreBuiltInListType(currentTagId)) {
    cmsTag = await fetchBookstoreCMSTagThroughCache(queryCache, currentTagId).catch((error) => {
      // 404 is the expected miss for unknown tag ids; anything else is upstream trouble.
      if (!(error instanceof FetchError && error.statusCode === 404)) {
        console.warn('[store] Failed to fetch CMS tag for sort decision:', error)
      }
      return undefined
    })
  }
  // Conditional tags arrive pre-sorted from the API so they skip the staking re-sort only;
  // the staking fetch still runs since cmsProducts decorates items with staking data.
  const isConditionalTag = !!cmsTag?.isConditional

  // Fetch staking books first so CMS tag items can be sorted by staking. Pre-ranked lists
  // need neither the fetch nor the sort.
  if (!isPreRankedTag) {
    await bookstoreStore.fetchStakingBooks(apiSortValue, { isRefresh, limit: 100 }).catch((error) => {
      console.warn('[store] Failed to fetch staking data for CMS tag sorting:', error)
    })
  }

  // Capture the items array reference before fetch so we can detect
  // if the store replaced it (e.g. on refresh or expired-offset retry)
  const currentTagKey = getBookstoreScopedKey(currentTagId, currentIsLibrary)
  const itemsBefore = bookstoreStore.bookstoreCMSProductsByTagKeyMap[currentTagKey]?.items
  const countBefore = isRefresh ? 0 : (itemsBefore?.length ?? 0)
  await bookstoreStore.fetchCMSProductsByTagId(currentTagId, { isRefresh, isLibrary: currentIsLibrary })

  // Sort only the new batch by staking amount (skip 'latest', 'latest-picks' and new-books-* tags
  // which preserve Airtable order, the pre-ranked lists, and conditional tags)
  if (
    !['latest', 'latest-picks'].includes(currentTagId)
    && !currentTagId.startsWith(NEW_BOOKS_TAG_PREFIX)
    && !isPreRankedTag
    && !isConditionalTag
  ) {
    const items = bookstoreStore.bookstoreCMSProductsByTagKeyMap[currentTagKey]?.items
    if (items === itemsBefore && items?.length === countBefore) return
    // If the array was replaced (refresh or offset-refresh), sort from 0
    const sortingFromIndex = (items === itemsBefore) ? countBefore : 0
    if (items && sortingFromIndex < items.length) {
      const stakingItems = bookstoreStore.getStakingBooks(apiSortValue).items
      const stakingMap = new Map(stakingItems.map(item => [item.nftClassId.toLowerCase(), item.totalStaked]))
      const newBatch = items.slice(sortingFromIndex)
      newBatch.sort((a, b) => {
        const aStaked = stakingMap.get(a.classId?.toLowerCase() || '') ?? 0n
        const bStaked = stakingMap.get(b.classId?.toLowerCase() || '') ?? 0n
        if (aStaked === bStaked) return 0
        return aStaked < bStaked ? 1 : -1
      })
      items.splice(sortingFromIndex, newBatch.length, ...newBatch)
    }
  }
}

// Returns whether the fetch completed without surfacing an error, so callers
// (e.g. the infinite-scroll watcher) can avoid chaining a follow-up fetch —
// and a second error modal — after a genuine failure.
async function fetchItems({ lazy = false, isRefresh = false } = {}): Promise<boolean> {
  // Both halves carry weight: a restored listing has items but was never fetched
  // this session, and a fetched-but-empty listing must stay retryable.
  if (lazy && products.value.items.length > 0 && products.value.hasFetchedItems) {
    return true
  }
  if (isSearchMode.value) {
    try {
      // Only the first colon ends the type; a search term may contain colons of its own.
      const [type, ...searchTermParts] = searchQuery.value.split(':')
      const searchTerm = searchTermParts.join(':')
      if (type === 'affiliate' && searchTerm) {
        await bookstoreStore.fetchAffiliateBooks(searchTerm, {
          isRefresh,
          isLibrary: isLibraryTab.value,
        })
      }
      else if (type && searchTerm) {
        await bookstoreStore.fetchSearchResults(
          type as Parameters<typeof bookstoreStore.fetchSearchResults>[0],
          searchTerm,
          {
            isRefresh,
            isLibrary: isLibraryTab.value,
          },
        )
      }
      return true
    }
    catch (error) {
      // A navigation-aborted fetch isn't a failure worth a modal.
      if (!isOnline.value || getIsAbortError(error)) return false
      await handleError(error, {
        title: isRefresh ? $t('store_fetch_items_error') : $t('store_fetch_more_items_error'),
        actions: getFetchItemsErrorActions(),
      })
      return false
    }
  }

  try {
    await fetchTagItems({ isRefresh })
    return true
  }
  catch (error) {
    if (!isOnline.value || getIsAbortError(error)) return false
    await handleError(error, {
      title: isRefresh ? $t('store_fetch_items_error') : $t('store_fetch_more_items_error'),
      actions: getFetchItemsErrorActions(),
      customHandlerMap: {
        // Still load-bearing without its own actions: downgrades the modal to a
        // warning and suppresses the stack dump an upstream 500 doesn't warrant.
        500: {
          level: 'warning',
        },
      },
    })
    return false
  }
}

const router = useRouter()
onMounted(async () => {
  // Validate before the tab redirect below: onMounted won't re-run after it,
  // so an invalid tag would otherwise never be cleaned on the target tab.
  const tagValidation = await validateTagDeepLinkIfNeeded()
  if (tagValidation === 'navigated') return

  // The variant read can take seconds, and a reader may leave meanwhile.
  // The page's own route is frozen once it leaves, so read the router's;
  // by path, as another category or publisher is a fresh page instance of the same route name.
  const startPath = router.currentRoute.value.path
  const getHasLeftPage = () => router.currentRoute.value.path !== startPath

  if (!isLibraryTab.value && routeUserId.value) {
    // A publisher route is never redirected,
    // so it logs once the variant is known, without blocking.
    fetchIsStoreVisibleInApp().then((isVisible) => {
      // The event reads the location when sent, so a late one would name the wrong page.
      if (getHasLeftPage()) return
      useLogEvent(isVisible ? 'store_view' : 'library_view')
    })
  }
  else {
    // The library tab never waits for the variant;
    // the store tab does, as its answer picks the tab.
    const targetName = !isLibraryTab.value && (await fetchIsStoreVisibleInApp()) ? 'store' : 'library'
    // A reader who left stays where they went.
    if (getHasLeftPage()) return
    // Log before redirecting: this shared page component won't re-run onMounted
    // after navigateTo, so app users sent /store -> /library would never log.
    useLogEvent(targetName === 'store' ? 'store_view' : 'library_view')
    // The publisher route (here /library/@<id>) is a destination in its own right,
    // not a tab to be redirected.
    if (!routeUserId.value && routeName.value !== targetName) {
      await navigateTo(localeRoute({ name: targetName, params: route.params, query: route.query }), { replace: true })
      return
    }
  }

  // Dropping an invalid tag resolves back to the default; the tagId watcher refetches.
  if (tagValidation === 'stripped') return

  if (!getStoreTagIdFromRoute(route) && !isSearchMode.value) {
    await storePageState.restoreIfNeeded()
  }

  if (isSearchMode.value) {
    // The owner-wallet profile resolves via its own query, keyed off the route.
    await Promise.all([
      fetchItems({ lazy: true }),
      fetchTagItems().catch(() => {
        // Ignore errors when fetching tag items in search mode
      }),
    ])
    return
  }

  // Stale-while-revalidate: render persisted data immediately and refresh in the background.
  // The tags fetch lives with the header in the store.vue parent.
  if (products.value.items.length > 0 && isOnline.value) {
    fetchItems({ isRefresh: true })
    return
  }

  await fetchItems({ lazy: true })
})

onBeforeRouteLeave((to) => {
  // Keep scroll/tag state only when staying within the same tab (store ↔ store,
  // library ↔ library) or opening a gift card's /gift/plus, which returns here like a
  // product page; switching tabs, leaving or the `/` search shortcut clears it.
  const toBaseName = getRouteBaseNameString(to)
  const shouldKeepState = (
    (toBaseName.startsWith(listingRouteName.value) || toBaseName === 'gift-plus')
    && to.query.search !== '1'
  )
  if (shouldKeepState) {
    // Save the 'default' marker, not the resolved id: the default listing's URL
    // carries no tag, and its id shifts with login state anyway.
    storePageState.save(isDefaultTagId.value ? 'default' : tagId.value, route.query as Record<string, string>)
  }
  else {
    storePageState.clear()
  }
})

const isLoadingMore = ref(false)
// The listing where auto-paging stopped at its cap with the sentinel still in view,
// since the observer won't re-fire until the sentinel leaves and re-enters.
// Keyed by URL so the button can't carry over to another tag or search.
const autoLoadPausedPath = ref<string>()
const isAutoLoadPaused = computed(() => autoLoadPausedPath.value === route.fullPath)
async function loadMoreItems() {
  // Serialize: both the sentinel watcher and the Load more button call this,
  // and overlapping runs would stack fetches (and duplicate error modals).
  if (isLoadingMore.value) return
  isLoadingMore.value = true
  try {
    const pathAtStart = route.fullPath
    const tagIdAtStart = tagId.value
    const hasHitCap = await fetchWhileSentinelVisible({
      fetchPage: async () => {
        // The store skips a fetch while one for the same listing is in flight (e.g. the
        // background refresh on return), which would read as a stalled cursor, so wait it out.
        if (products.value.isFetchingItems) {
          await until(() => products.value.isFetchingItems).toBe(false)
          // `products` follows the route, so a switch mid-wait would page the new listing.
          if (route.fullPath !== pathAtStart) return false
        }
        return fetchItems()
      },
      getCursor: () => products.value.nextItemsKey,
      isSentinelStillVisible: async () => {
        await nextTick()
        // Observer callbacks land after the next frame's rendering step.
        await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve)))
        return shouldLoadMore.value && tagId.value === tagIdAtStart
      },
    })
    autoLoadPausedPath.value = hasHitCap ? pathAtStart : undefined
  }
  finally {
    isLoadingMore.value = false
  }
}
watch(shouldLoadMore, (isSentinelVisible) => {
  if (isSentinelVisible) loadMoreItems()
})

async function handleFetchItemsErrorRetryButtonClick() {
  useLogEvent('store_fetch_items_error_retry', { tag_id: tagId.value })
  window.scrollTo({ top: 0 })
  await fetchItems({ isRefresh: true })
}

function handleContactUsClick() {
  useLogEvent(isLibraryTab.value ? 'library_no_search_results_contact_click' : 'store_no_search_results_contact_click', { search_term: querySearchTerm.value })
  const searchTerm = querySearchTerm.value || queryAuthorName.value || queryPublisherName.value || ownerWallet.value
  const prefilledMessage = isLibraryTab.value
    ? $t('library_no_search_results_contact_prefill', { term: searchTerm })
    : $t('store_no_search_results_contact_prefill', { term: searchTerm })
  intercom.showNewMessage(prefilledMessage)
}
</script>

<!--
  Unscoped on purpose: the target is <body>, which useHead marks `library-chart`,
  so the rule lives beside the code that sets it, not in the global stylesheet.
  Pinned to the top, so a long chart doesn't smear the wash down the page.
-->
<style>
body.library-chart {
  background-image: linear-gradient(
    to bottom,
    color-mix(in oklab, var(--color-theme-cyan) 18%, transparent),
    transparent
  );
  background-repeat: no-repeat;
  background-size: 100% 30rem;
}
</style>
