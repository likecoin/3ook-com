import * as Sentry from '@sentry/nuxt'
import {
  COINBASE_COOP_CHECK_LOG,
  EPUB_RANGE_LOG_PREFIX,
  getIsExpectedNotFoundError,
  getIsInjectedScriptEvalError,
  getIsNativePostMessageAccessError,
  METAMASK_INVALID_UNLOCK_STATE_LOG,
  METAMASK_REVOKE_PERMISSIONS_LOG,
  RESIZE_OBSERVER_LOOP_PATTERN,
  WALLET_CONNECT_IDB_TEARDOWN,
  WALLET_CONNECT_PROPOSAL_EXPIRED,
  IDB_UNKNOWN_ERROR_PATTERN,
  WALLET_TAB_INACTIVE_PATTERN,
  WEB3MODAL_API_LOAD_FAILED_PATTERN,
  WEIXIN_BRIDGE_MISSING,
} from './app/utils/error-capture-filter'

const sentryDsn = useRuntimeConfig().public.sentryDsn
if (sentryDsn) {
  Sentry.init({
    // If set up, you can use your runtime config here
    // dsn: useRuntimeConfig().public.sentry.dsn,
    dsn: sentryDsn,

    sendDefaultPii: true,

    // If you don't want to use Session Replay, just remove the line below:
    integrations: [
      Sentry.piniaIntegration(usePinia()),
      Sentry.captureConsoleIntegration({ levels: ['error'] }),
    ],

    // Third-party console.error noise captureConsoleIntegration promotes to exceptions;
    // shares the PostHog filter's strings. The object-captured marker is absent by design:
    // ignoreErrors can't see the synthetic flag, and a blanket match would hide real bugs.
    ignoreErrors: [
      '["@context"].toLowerCase',
      WALLET_CONNECT_IDB_TEARDOWN,
      WALLET_TAB_INACTIVE_PATTERN,
      WALLET_CONNECT_PROPOSAL_EXPIRED,
      METAMASK_REVOKE_PERMISSIONS_LOG,
      METAMASK_INVALID_UNLOCK_STATE_LOG,
      EPUB_RANGE_LOG_PREFIX,
      IDB_UNKNOWN_ERROR_PATTERN,
      COINBASE_COOP_CHECK_LOG,
      WEIXIN_BRIDGE_MISSING,
      WEB3MODAL_API_LOAD_FAILED_PATTERN,
      RESIZE_OBSERVER_LOOP_PATTERN,
    ],

    beforeSend(event, hint) {
      if (getIsExpectedNotFoundError(hint.originalException)) return null
      if (getIsNativePostMessageAccessError(event)) return null
      if (getIsInjectedScriptEvalError(event)) return null
      return event
    },

    // Setting this option to true will print useful information to the console while you're setting up Sentry.
    debug: false,
  })
}
