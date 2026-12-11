import { setUser as setSentryUser } from '@sentry/nuxt'
import { v5 as uuidv5 } from 'uuid'
import { sha256 } from 'viem'
import type { User } from '#auth-utils'
import {
  getIsInternalLLSource,
  type PlusUpsellSlot,
  type PlusUpsellSource,
  type TTSSampleAction,
  type TTSSamplePlacement,
} from '~~/shared/constants/analytics'
import type { RegionCode } from '~~/shared/types/user-settings'
import { getEffectiveLikerPlusTier } from '~~/shared/utils/subscription'

interface EventParams {
  [key: string]: unknown
}

// Intercom caps unique event names at 120 per workspace. Only forward events
// that give CS agents meaningful context for a user's ticket; all other events
// still reach PostHog / GA4 / Meta Pixel unchanged.
const INTERCOM_EVENT_ALLOWLIST = new Set<string>([
  // Auth & account state
  'sign_up',
  'login',
  'login_error',
  'login_wallet_rejected',
  'login_email_already_used',
  'register_email_already_used',
  'register_invalid_account_id',
  'login_panel_open',
  'login_register_cancelled',
  'login_v1_auto_migrate_success',
  'login_v1_auto_migrate_error',

  // Commerce funnel
  'view_item',
  'add_to_cart',
  'remove_from_cart',
  'view_cart',
  'begin_checkout',
  'purchase',
  'checkout_error',

  // Gift & claim flows
  'claim_started',
  'claim_error',
  'claim_timeout',
  'plus_gift_claimed',

  // Subscription
  'start_trial',
  'subscribe',
  'subscription_button_click',
  'subscription_login_required',
  'subscription_checkout_error',

  // Reader engagement
  'reading_session_start',
  'reading_session_end',
  'shelf_open_book',
  'shelf_download_book',

  // TTS outcomes
  'tts_start',
  'tts_completed',
  'tts_error',
  'tts_try_modal_open',
  'tts_trial_exhausted',
  'tts_trial_chip_impression',
  'tts_trial_chip_click',

  // Annotations
  'annotation_created',
  'export_annotations',

  // Wallet / high-stakes on-chain
  'burn_nft_success',
  'burn_nft_error',
  'stake_success',
  'unstake_amount_success',
  'donate_reward_success',
  'claim_rewards_success',
  'staking_claim_all_rewards_success',
  'migrate_legacy_book_button_click',
  'account_delete_account_success',
  'export_private_key',
  'customer_service',

  // Deposit / withdraw actions
  'deposit_button_click',
  'deposit_withdraw_button_click',
  'deposit_claim_rewards_button_click',
])

// Events that the API server (likecoin-api-public) also fires via posthog-node from the
// Stripe webhook handler. Both sides build the same URL string from (eventName,
// transaction_id) and hash it under RFC 4122 NAMESPACE_URL to get a deterministic uuidv5,
// which is passed as `CaptureOptions.uuid`. PostHog's ClickHouse dedup tuple
// (timestamp, distinct_id, event, uuid) then collapses the pair into one row. The
// matching server helper lives in likecoin-api-public/src/util/posthog.ts — the URL
// format below is the contract; keep both sides identical or dedup breaks silently.
// The 5 entries below are the subset of likecoin-api-public's SERVER_EVENT_MAP that the
// browser also fires (from success pages after a user action).
const POSTHOG_SERVER_MIRRORED_EVENTS = new Set<string>([
  'begin_checkout',
  'purchase',
  'start_trial',
  'subscribe',
  'plus_acquisition',
])

// The host must be a fixed literal: substituting useRuntimeConfig().public.siteUrl or
// any env-aware hostname would flip between testnet/mainnet and silently break dedup.
function derivePostHogEventUUID(eventName: string, transactionId: string): string {
  return uuidv5(`https://3ook.com/posthog-dedup/${eventName}/${transactionId}`, uuidv5.URL)
}

// Conversion events the API server also mirrors to GA4 via the Measurement Protocol
// (logServerEvents -> logGA4Events), keyed to the same session by the gaClientId it persists
// into Stripe metadata at checkout. GA4 has no client<->server dedup key (unlike PostHog's uuid
// or Meta Pixel's eventID), so the browser must not emit an event the server also sends. The
// server fires GA4 only when value+currency are present (logServerEvents returns early otherwise),
// so the client mirrors that exact gate below; value-less calls (e.g. cart/gift begin_checkout,
// which have no server mirror) must keep firing from the browser. Kept separate from
// POSTHOG_SERVER_MIRRORED_EVENTS because PostHog is mirrored regardless of value+currency.
const GA4_SERVER_MIRRORED_EVENTS = new Set<string>([
  'begin_checkout',
  'purchase',
  'start_trial',
  'subscribe',
  'plus_acquisition',
])

export function useLogEvent(eventName: string, eventParams: EventParams = {}) {
  // Skip the client emit only when the server will mirror this conversion to GA4 — i.e. when
  // value+currency are present, matching the server's own gate (see GA4_SERVER_MIRRORED_EVENTS)
  // — to avoid double-counting; the server's Measurement Protocol event is then authoritative.
  const isGA4ServerMirrored = GA4_SERVER_MIRRORED_EVENTS.has(eventName)
    && typeof eventParams.value === 'number' && Number.isFinite(eventParams.value)
    && typeof eventParams.currency === 'string' && !!eventParams.currency
  if (!isGA4ServerMirrored) {
    try {
      const { proxy } = useScriptGoogleAnalytics()
      proxy.gtag('event', eventName, eventParams)
    }
    catch (error) {
      console.error(`Failed to track event: ${eventName}`, error, eventParams)
    }
  }

  try {
    // Maps our GA4-style event names to Meta Pixel standard events. Prefer GA4
    // recommended names as keys; app-specific names (e.g. store/library search
    // submit) map to the closest Meta standard event.
    const eventNameMapping: { [key: string]: string } = {
      view_item: 'ViewContent',
      begin_checkout: 'InitiateCheckout',
      add_to_cart: 'AddToCart',
      add_to_wishlist: 'AddToWishlist',
      purchase: 'Purchase',
      store_search_submit: 'Search',
      library_search_submit: 'Search',
      sign_up: 'CompleteRegistration',
      start_trial: 'StartTrial',
      subscribe: 'Subscribe',
    }
    if (eventNameMapping[eventName]) {
      const {
        transaction_id: paymentId,
        value,
        currency,
        items,
        predicted_ltv: predictedLTV,
        search_term: searchString,
      } = eventParams
      const metaEventName = eventNameMapping[eventName]
      const eventId = paymentId ? `${metaEventName}_${paymentId}` : undefined
      const { proxy } = useScriptMetaPixel()
      proxy.fbq('track', metaEventName, {
        currency,
        value,
        order_id: paymentId,
        content_type: items ? 'product' : undefined,
        contents: Array.isArray(items)
          ? items.map(i => ({
              id: i.id,
              quantity: i.quantity || 1,
            }))
          : undefined,
        content_ids: Array.isArray(items) ? items.map(i => i.id) : undefined,
        predicted_ltv: predictedLTV,
        search_string: searchString,
      }, { eventID: eventId })
    }

    // Custom (non-standard) Meta events. PlusAcquisition is the unified Plus
    // conversion signal fired alongside start_trial/subscribe; optimize ad sets on it.
    const customEventNameMapping: { [key: string]: string } = {
      plus_acquisition: 'PlusAcquisition',
    }
    if (customEventNameMapping[eventName]) {
      const {
        transaction_id: paymentId,
        value,
        currency,
        predicted_ltv: predictedLTV,
        is_trial: isTrial,
      } = eventParams
      const metaEventName = customEventNameMapping[eventName]
      const eventId = paymentId ? `${metaEventName}_${paymentId}` : undefined
      const { proxy } = useScriptMetaPixel()
      proxy.fbq('trackCustom', metaEventName, {
        currency,
        value,
        order_id: paymentId,
        predicted_ltv: predictedLTV,
        is_trial: isTrial,
      }, { eventID: eventId })
    }
  }
  catch {
    console.error(`Failed to track event with Meta Pixel: ${eventName}`, eventParams)
  }

  if (INTERCOM_EVENT_ALLOWLIST.has(eventName)) {
    try {
      const { items, ...params } = eventParams
      if (items) {
        params.items = JSON.stringify(items)
      }
      useIntercom().trackEvent(eventName, params)
    }
    catch (error) {
      console.error(`Failed to log event to Intercom: ${eventName}`, error)
    }
  }

  try {
    const { proxy } = useScriptPostHog()
    const posthogParams = { ...eventParams }
    if (Array.isArray(posthogParams.items)) {
      const classIds = posthogParams.items
        .map((item: { id?: string }) => item.id?.split('-')[0])
        .filter((id): id is string => !!id && id.startsWith('0x'))
      if (classIds.length) {
        posthogParams.nft_class_ids = classIds.join(',')
      }
    }
    const transactionId = typeof posthogParams.transaction_id === 'string'
      ? posthogParams.transaction_id
      : undefined
    const captureOptions = POSTHOG_SERVER_MIRRORED_EVENTS.has(eventName) && transactionId
      ? { uuid: derivePostHogEventUUID(eventName, transactionId) }
      : undefined
    proxy.posthog.capture(eventName, { app: '3ook', ...posthogParams }, captureOptions)
  }
  catch (error) {
    console.error(`Failed to log event to PostHog: ${eventName}`, error)
  }
}

// Snapshotted at setup, not read at emit time: `middleware/query.global.ts`
// keeps rewriting the live query as the reader navigates on, so only the value
// this route was entered with names the surface that sent them here.
export function useEntryLinkTagProperties() {
  const getRouteQuery = useRouteQuery()
  const { isLLMediumCarried, isLLSourceCarried } = useCarriedLinkTags().value
  return {
    ll_medium: getRouteQuery('ll_medium') || undefined,
    ll_source: getRouteQuery('ll_source') || undefined,
    ll_content: getRouteQuery('ll_content') || undefined,
    // A carried tag names the last tagged link this reader followed, not the
    // surface that produced this event — segment on it before trusting either.
    is_ll_medium_carried: isLLMediumCarried,
    is_ll_source_carried: isLLSourceCarried,
  }
}

// The slot rides its own properties rather than being read back off the URL:
// `middleware/query.global.ts` carries `ll_*` across every navigation, so a
// tagged pageview does not mean the user clicked that slot.
export function useLogPlusUpsell(
  action: 'click' | 'impression',
  {
    llMedium,
    llSource,
    nftClassId,
  }: {
    llMedium: PlusUpsellSlot
    llSource?: PlusUpsellSource
    nftClassId?: string
  },
) {
  useLogEvent(`plus_upsell_${action}`, {
    ll_medium: llMedium,
    ll_source: llSource,
    nft_class_id: nftClassId,
  })
}

// Every property travels with the sample object, so no call site can report a
// play without the placement and language needed to tell the two /member
// surfaces apart.
export function useLogTTSSample(
  action: TTSSampleAction,
  {
    sample,
    placement,
  }: {
    sample: TTSSample | null
    placement: TTSSamplePlacement
  },
) {
  if (!sample) return
  useLogEvent(`tts_sample_${action}`, {
    sample: sample.id,
    language: sample.language,
    placement,
  })
}

// `isPersonalized` is the response's own flag, never the surface's assumption.
// `rank` and `feedId` are what make the click joinable to its impression, so a
// ranking change can be measured instead of assumed.
export function useLogRecommendBookClick({
  nftClassId,
  isPersonalized,
  llMedium,
  llSource,
  rank,
  feedId,
  feedServeId,
  isLibrary,
}: {
  nftClassId: string
  isPersonalized: boolean
  llMedium?: string
  llSource?: string
  rank?: number
  feedId?: string
  feedServeId?: string
  isLibrary?: boolean
}) {
  useLogEvent('recommend_book_click', {
    // Normalized because the impression list is: surfaces spell class ids
    // differently, and the join is an exact string match.
    nft_class_id: normalizeNFTClassId(nftClassId),
    is_personalized: isPersonalized,
    ll_medium: llMedium,
    // Every editorial feed shares the empty `feedId`, so the surface's own
    // source is what keeps one page's grid apart from another's.
    ll_source: llSource || undefined,
    rank,
    // `??`, unlike the tags above: `''` is the editorial feed's real identity,
    // and dropping it leaves those clicks with no impression to divide by.
    feed_id: feedId ?? undefined,
    // `feedId` is shared by everyone served the same fallback ranking, so a
    // click joined on it alone over-joins; this narrows the join to one serving.
    feed_serve_id: feedServeId || undefined,
    is_library: isLibrary,
  })
}

// Named rather than left open, so an event that no dashboard reads cannot be
// introduced by a typo.
type RecommendBooksViewEventName
  = 'recommend_books_view' | 'store_for_you_view' | 'library_for_you_view'

// The impression half of that join. Both feeds report the ids they showed, so a
// click has a denominator; `personalizedCount` is separate from `isPersonalized`
// because a blended grid is partly personalized and partly editorial.
export function useLogRecommendBooksView({
  eventName,
  llMedium,
  llSource,
  isPersonalized,
  personalizedCount,
  isLibrary,
  bookCount,
  visibleCount,
  feedId,
  feedServeId,
  nftClassIds,
}: {
  eventName: RecommendBooksViewEventName
  llMedium?: string
  llSource?: string
  isPersonalized: boolean
  personalizedCount?: number
  isLibrary?: boolean
  bookCount: number
  visibleCount?: number
  feedId?: string
  feedServeId?: string
  nftClassIds: Array<string | undefined>
}) {
  useLogEvent(eventName, {
    ll_medium: llMedium,
    ll_source: llSource || undefined,
    is_personalized: isPersonalized,
    personalized_count: personalizedCount,
    is_library: isLibrary,
    book_count: bookCount,
    // `bookCount` counts every bound id; only this one was on screen.
    visible_count: visibleCount,
    feed_id: feedId ?? undefined,
    feed_serve_id: feedServeId || undefined,
    nft_class_ids: getLoggedImpressionIds(nftClassIds),
  })
}

// The browse grid's own impression, kept apart from the feed's rather than
// folded into it: an infinite list reports one event per batch, and it must not
// borrow `is_personalized`, which is the flag the feed's fallback is read by.
export function useLogBrowseBooksView({
  isLibrary,
  llMedium,
  llSource,
  tag,
  isSearch,
  batchIndex,
  nftClassIds,
}: {
  isLibrary: boolean
  llMedium?: string
  llSource?: string
  tag?: string
  isSearch?: boolean
  batchIndex: number
  nftClassIds: string[]
}) {
  useLogEvent(isLibrary ? 'library_books_view' : 'store_books_view', {
    ll_medium: llMedium,
    ll_source: llSource || undefined,
    is_library: isLibrary,
    tag: tag || undefined,
    is_search: isSearch,
    // Scroll depth within one list, so a deep batch is not read as a fresh view.
    batch_index: batchIndex,
    book_count: nftClassIds.length,
    nft_class_ids: getLoggedImpressionIds(nftClassIds),
  })
}

// The click half of `*_books_view`. `library_book_click` keeps its name, which
// predates the rank fields and is already read by dashboards.
export function useLogBrowseBookClick({
  isLibrary,
  nftClassId,
  rank,
  tag,
  llSource,
}: {
  isLibrary: boolean
  nftClassId: string
  rank?: number
  tag?: string
  llSource?: string
}) {
  useLogEvent(isLibrary ? 'library_book_click' : 'store_book_click', {
    // Normalized because the impression list is: the join is an exact match.
    nft_class_id: normalizeNFTClassId(nftClassId),
    rank,
    tag: tag || undefined,
    ll_source: llSource || undefined,
  })
}

// A superseded fetch and an offline device are not feed failures; the store
// page's own fetch path discards both. Timeouts are kept: apiFetch surfaces
// them as TimeoutError, and a hung feed is the failure most worth seeing.
export function useLogRecommendFetchError(error: unknown, {
  isSeeded = false,
  isLibrary = false,
}: {
  isSeeded?: boolean
  isLibrary?: boolean
} = {}) {
  const isTimeout = getIsTimeoutError(error)
  if (!isTimeout && getIsAbortError(error)) return
  if (import.meta.client && !navigator.onLine) return
  useLogEvent('recommend_fetch_error', {
    is_seeded: isSeeded,
    is_library: isLibrary,
    error_code: isTimeout ? 'timeout' : getErrorCode(error),
    error_message: getErrorEventMessage(error),
  })
}

// Same guard as the feed above: a superseded fetch and an offline device aren't
// session failures, while a timeout is. Scoped to app.vue's periodic refresh —
// the other refreshSessionInfo callers don't report, so this is not a total.
// Returns whether an event was sent so the caller can throttle on real reports
// only; a dropped abort or offline error must not consume its window.
export function useLogSessionPeriodicRefreshError(error: unknown, {
  isApp = false,
}: {
  isApp?: boolean
} = {}): boolean {
  const isTimeout = getIsTimeoutError(error)
  if (!isTimeout && getIsAbortError(error)) return false
  if (import.meta.client && !navigator.onLine) return false
  useLogEvent('session_periodic_refresh_error', {
    is_app: isApp,
    error_code: isTimeout ? 'timeout' : getErrorCode(error),
    error_message: getErrorEventMessage(error),
  })
  return true
}

// Person-property writes outside the identify flow (e.g. settings changes).
export function useSetLogPersonProperties(properties: Record<string, unknown>) {
  try {
    const { proxy } = useScriptPostHog()
    proxy.posthog.setPersonProperties(properties)
  }
  catch (error) {
    console.error('Failed to set person properties in PostHog', error)
  }
}

// Held per wallet until that wallet's identify: written earlier, it would land on
// the anonymous person and follow whichever wallet that person is later merged into.
// Persisted so a reload or abandoned login before identify does not lose it.
const PENDING_SIGN_UPS_KEY = 'posthog_pending_sign_ups'

function getPendingSignUps(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(PENDING_SIGN_UPS_KEY) || '{}')
  }
  catch {
    return {}
  }
}

function setPendingSignUps(pendingSignUps: Record<string, string>) {
  try {
    if (Object.keys(pendingSignUps).length) {
      localStorage.setItem(PENDING_SIGN_UPS_KEY, JSON.stringify(pendingSignUps))
    }
    else {
      localStorage.removeItem(PENDING_SIGN_UPS_KEY)
    }
  }
  catch (error) {
    console.error('Failed to store pending sign-ups', error)
  }
}

export function useSetLogSignUp(evmWallet: string) {
  setPendingSignUps({
    ...getPendingSignUps(),
    [evmWallet.toLowerCase()]: new Date().toISOString(),
  })
}

// Guards against `reset()` on the initial null user — stores/account.ts
// watches with `immediate: true`, so cold loads enter this fn before login
// state hydrates; resetting then would wipe attribution super-properties.
let hasIdentifiedPostHog = false

export function useSetLogUser(user: User | null, locale: string, region?: RegionCode) {
  // Set user in Sentry
  if (!user) {
    setSentryUser(null)
  }
  else {
    setSentryUser({
      id: user?.evmWallet,
      email: user?.email,
      username: user?.displayName || user?.evmWallet || user?.likeWallet,
    })
  }

  const hashedWallet = user
    ? sha256(user.evmWallet as `0x${string}`)
    : undefined

  // Set user ID in Google Analytics
  try {
    const { proxy } = useScriptGoogleAnalytics()
    if (!user) {
      proxy.gtag('set', {
        user_id: null,
      })
    }
    else {
      proxy.gtag('set', {
        user_id: hashedWallet,
        user_data: { email: user.email || undefined },
      })
      ;(proxy.gtag as (...args: unknown[]) => void)('set', 'user_properties', {
        is_liker_plus: !!user.isLikerPlus,
        login_method: user.loginMethod,
        locale,
      })
    }
  }
  catch (error) {
    console.error('Failed to set user ID in Google Analytics', error)
  }

  const { proxy } = useScriptMetaPixel()
  const metaPixelId = useRuntimeConfig().public.scripts.metaPixel.id
  if (metaPixelId && user?.evmWallet) {
    try {
      proxy.fbq('init', metaPixelId, {
        em: user?.email,
        external_id: hashedWallet,
      })
    }
    catch (error) {
      console.error('Failed to initialize Meta Pixel with user data', error)
    }
  }

  // In app, the native SDK owns identity (driven by identifyUser/resetUser
  // below). In the browser, sync identity via the web SDK.
  if (import.meta.client && !isNativeIntercomAvailable()) {
    try {
      if (!user) {
        const { app_id } = window.intercomSettings || {}
        window.intercomSettings = app_id ? { app_id } : {}
        useIntercom().shutdown()
      }
      else {
        const userSettings = {
          intercom_user_jwt: user.intercomToken,
          session_duration: 2592000000, // 30d
          user_id: user.likerId,
          email: user.email,
          name: user.displayName || user.evmWallet || user.likeWallet,
          avatar: user.avatar
            ? {
                type: 'avatar',
                image_url: user.avatar,
              }
            : undefined,
          evm_wallet: user.evmWallet,
          like_wallet: user.likeWallet,
          login_method: user.loginMethod,
          locale,
        }
        window.intercomSettings = { ...window.intercomSettings, ...userSettings }
        useIntercom().updateUser(userSettings)
      }
    }
    catch (error) {
      console.error('Failed to set user data in Intercom', error)
    }
  }

  try {
    const { proxy, onLoaded } = useScriptPostHog()
    if (user) {
      hasIdentifiedPostHog = true
      onLoaded(({ posthog }) => {
        // Source attribution from persisted super-properties; the URL may have
        // been stripped by a Magic Link redirect before identify fires.
        const lastTouch: Record<string, string> = {}
        const firstTouch: Record<string, string> = {}
        for (const key of [...POSTHOG_ATTRIBUTION_KEYS, ...POSTHOG_LINK_TAG_KEYS]) {
          const last = posthog.get_property(key)
          if (typeof last === 'string' && last) lastTouch[key] = last
        }
        // Pre-split clients held internal `ll_source` values in `initial_utm_*`;
        // skip the whole group so $set_once never freezes them onto the person.
        const storedInitialUTMSource = posthog.get_property('initial_utm_source')
        const hasInternalInitialUTMSource = (
          typeof storedInitialUTMSource === 'string'
          && getIsInternalLLSource(storedInitialUTMSource)
        )
        const firstTouchKeys: readonly string[] = hasInternalInitialUTMSource
          ? [
              ...POSTHOG_ATTRIBUTION_KEYS.filter(key => !key.startsWith('utm_')),
              ...POSTHOG_LINK_TAG_KEYS,
            ]
          : [...POSTHOG_ATTRIBUTION_KEYS, ...POSTHOG_LINK_TAG_KEYS]
        for (const key of firstTouchKeys) {
          const first = posthog.get_property(`initial_${key}`)
          if (typeof first === 'string' && first) firstTouch[`initial_${key}`] = first
        }
        const {
          [user.evmWallet.toLowerCase()]: signedUpAt,
          ...otherPendingSignUps
        } = getPendingSignUps()
        if (signedUpAt) {
          // PostHog workflow filters cannot read person.created_at.
          firstTouch.signed_up_at = signedUpAt
          setPendingSignUps(otherPendingSignUps)
        }
        posthog.identify(
          user.evmWallet,
          {
            email: user.email || undefined,
            name: user.displayName || user.evmWallet || user.likeWallet,
            locale,
            region,
            is_liker_plus: !!user.isLikerPlus,
            // Discriminates Civic from Plus; `is_liker_plus` stays true for both.
            // Null rather than undefined so a downgrade clears the stored value.
            liker_plus_tier: getEffectiveLikerPlusTier(user) ?? null,
            login_method: user.loginMethod,
            ...lastTouch,
          },
          firstTouch,
        )
      })
    }
    else if (hasIdentifiedPostHog) {
      hasIdentifiedPostHog = false
      proxy.posthog.reset()
    }
  }
  catch (error) {
    console.error('Failed to set user data in PostHog', error)
  }

  // Sync user identity to the native app for its own analytics SDKs
  // and (when supported) the native Intercom SDK. Older app builds
  // that don't know about intercomToken simply ignore the extra fields.
  if (isNativeWebView()) {
    if (user) {
      postToNative({
        type: 'identifyUser',
        userId: user.evmWallet,
        gaUserId: hashedWallet,
        email: user.email || undefined,
        displayName: user.displayName || user.evmWallet || user.likeWallet,
        isLikerPlus: !!user.isLikerPlus,
        likerPlusTier: getEffectiveLikerPlusTier(user),
        loginMethod: user.loginMethod,
        locale,
        // Intercom Identity Verification token + correlation IDs.
        intercomToken: user.intercomToken,
        likerId: user.likerId,
        evmWallet: user.evmWallet,
        likeWallet: user.likeWallet,
      })
    }
    else {
      postToNative({ type: 'resetUser' })
    }
  }
}
