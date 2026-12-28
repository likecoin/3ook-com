import { ResourceUnavailableRpcError } from 'viem'
import { describe, expect, it } from 'vitest'
import {
  getIsExpectedNotFoundError,
  getIsIgnoredCapturedException,
  getIsInjectedScriptEvalError,
  getIsLocalhostHostname,
  getIsNativePostMessageAccessError,
  getStableExceptionFingerprint,
  METAMASK_INVALID_UNLOCK_STATE_LOG,
  normalizeCapturedExceptionMessage,
  RESIZE_OBSERVER_LOOP_PATTERN,
  WEB3MODAL_API_LOAD_FAILED_PATTERN,
  WEIXIN_BRIDGE_MISSING,
} from '~/utils/error-capture-filter'

describe('getIsIgnoredCapturedException', () => {
  it('drops WalletConnect IndexedDB teardown', () => {
    expect(getIsIgnoredCapturedException({
      value: 'Failed to execute \'transaction\' on \'IDBDatabase\': The database connection is closing.',
      mechanism: { synthetic: false },
    })).toBe(true)
  })

  it('drops an expired WalletConnect session proposal', () => {
    expect(getIsIgnoredCapturedException({
      value: 'Error: Proposal expired',
      mechanism: { synthetic: false },
    })).toBe(true)
  })

  it.each([
    { type: 'UnknownError', value: 'Internal error.' },
    { type: 'Error', value: 'UnknownError: Internal error.' },
    { type: 'UnknownError', value: 'Internal error opening backing store for indexedDB.open.' },
    { type: 'UnknownError', value: 'Connection to Indexed Database server lost. Refresh the page to try again' },
    { type: 'UnknownError', value: 'Database deleted by request of the user' },
    { type: 'UnknownError', value: 'The operation failed for reasons unrelated to the database itself and not covered by any other error code.' },
    { value: 'UnknownError: Failed to read large IndexedDB value' },
  ])('drops browser IndexedDB failure: $type $value', (exception) => {
    expect(getIsIgnoredCapturedException(exception)).toBe(true)
  })

  it.each([
    { type: 'UnknownError', value: 'Failed to load the payment sheet' },
    { type: 'Error', value: 'Internal error.' },
    { type: 'Error', value: 'Failed to save book progress to database' },
  ])('keeps an error that is not an IndexedDB UnknownError: $type $value', (exception) => {
    expect(getIsIgnoredCapturedException(exception)).toBe(false)
  })

  it('drops the injected wallet refusing connect from an inactive tab', () => {
    const error = new ResourceUnavailableRpcError(new Error('The tab is not active'))
    expect(getIsIgnoredCapturedException({ value: error.message, mechanism: { synthetic: false } })).toBe(true)
  })

  it('keeps other unavailable-resource errors', () => {
    const error = new ResourceUnavailableRpcError(new Error('Request of type \'wallet_requestPermissions\' already pending'))
    expect(getIsIgnoredCapturedException({ value: error.message, mechanism: { synthetic: false } })).toBe(false)
  })

  // posthog-js joins the console.error arguments, so MetaMask's error object
  // trails the message as [object Object].
  it('drops MetaMask logging the wallet_revokePermissions failure on disconnect', () => {
    expect(getIsIgnoredCapturedException({
      value: 'MetaMask - RPC Error: The method "wallet_revokePermissions" does not exist / is not available. [object Object]',
      mechanism: { synthetic: true },
    })).toBe(true)
  })

  it.each([
    'MetaMask - RPC Error: User rejected the request. [object Object]',
    'Error: wallet_revokePermissions failed',
  ])('keeps other MetaMask RPC errors and unprefixed mentions: %s', (value) => {
    expect(getIsIgnoredCapturedException({ value, mechanism: { synthetic: true } })).toBe(false)
  })

  // The four shapes WalletConnect's pino logger produced in production; all
  // reported synthetic: true, none carried a message worth triaging.
  it.each([
    'Object captured as exception with keys: level, time',
    'Object captured as exception with keys: context, level, msg, time',
    'Object captured as exception with keys: level, msg, time',
    'Object captured as exception with keys: context, level, time',
  ])('drops synthetic object-captured exception: %s', (value) => {
    expect(getIsIgnoredCapturedException({ value, mechanism: { synthetic: true } })).toBe(true)
  })

  it('keeps a non-synthetic object-captured exception', () => {
    // The EMAIL_ALREADY_USED shape thrown by our own code — a real bug.
    expect(getIsIgnoredCapturedException({
      value: 'Object captured as exception with keys: data, statusCode',
      mechanism: { synthetic: false },
    })).toBe(false)
  })

  it('keeps an object-captured exception with no mechanism reported', () => {
    expect(getIsIgnoredCapturedException({
      value: 'Object captured as exception with keys: data, statusCode',
    })).toBe(false)
  })

  it('matches the marker when posthog prefixes a class name', () => {
    expect(getIsIgnoredCapturedException({
      value: '\'Foo\' captured as exception with keys: level, time',
      mechanism: { synthetic: true },
    })).toBe(true)
  })

  it('drops Coinbase Wallet SDK failing its own COOP header check', () => {
    expect(getIsIgnoredCapturedException({
      value: 'Error checking Cross-Origin-Opener-Policy: Failed to fetch',
      mechanism: { synthetic: true },
    })).toBe(true)
  })

  // Logged when the check finds same-origin,
  // which would break the Smart Wallet popup, so it must still reach us.
  it('keeps Coinbase Wallet SDK reporting a same-origin COOP header', () => {
    expect(getIsIgnoredCapturedException({
      value: 'Coinbase Wallet SDK requires the Cross-Origin-Opener-Policy header to not be set to \'same-origin\'.',
      mechanism: { synthetic: true },
    })).toBe(false)
  })

  it('keeps ordinary application errors', () => {
    expect(getIsIgnoredCapturedException({
      value: 'TypeError: Cannot read properties of undefined (reading \'packaging\')',
      mechanism: { synthetic: false },
    })).toBe(false)
  })
})

describe('getIsExpectedNotFoundError', () => {
  it('drops a fatal 404 thrown by a page', () => {
    expect(getIsExpectedNotFoundError(createError({ statusCode: 404, fatal: true }))).toBe(true)
  })

  it.each([400, 403, 500])('keeps a %i Nuxt error', (statusCode) => {
    expect(getIsExpectedNotFoundError(createError({ statusCode, fatal: true }))).toBe(false)
  })

  // A raw fetch 404 escaping to Vue is a bug, not a page rejecting a missing book.
  it('keeps a non-Nuxt error that carries a 404', () => {
    expect(getIsExpectedNotFoundError(Object.assign(new Error('Not Found'), { statusCode: 404 }))).toBe(false)
  })

  it.each([undefined, null, 'Not Found'])('keeps %o', (value) => {
    expect(getIsExpectedNotFoundError(value)).toBe(false)
  })
})

// Sentry's ignoreErrors matches a string anywhere in the message.
describe('WEIXIN_BRIDGE_MISSING', () => {
  it('matches the missing WeChat bridge', () => {
    const message = 'TypeError: undefined is not an object (evaluating \'window.weixinPostMessageHandlers.weixinDispatchMessage.postMessage\')'
    expect(message.includes(WEIXIN_BRIDGE_MISSING)).toBe(true)
  })

  it('keeps other undefined lookups', () => {
    const message = 'TypeError: undefined is not an object (evaluating \'window.webkit.messageHandlers.postMessage\')'
    expect(message.includes(WEIXIN_BRIDGE_MISSING)).toBe(false)
  })
})

describe('WEB3MODAL_API_LOAD_FAILED_PATTERN', () => {
  it.each([
    'Load failed (api.web3modal.org)',
    'TypeError: Load failed (api.web3modal.org)',
  ])('matches %s', (message) => {
    expect(WEB3MODAL_API_LOAD_FAILED_PATTERN.test(message)).toBe(true)
  })

  it.each([
    'TypeError: Load failed',
    'TypeError: Load failed (api.3ook.com)',
    'TypeError: Load failed (rpc.walletconnect.org)',
    '[GET] "https://api.web3modal.org/getWallets": <no response> Load failed',
  ])('keeps %s', (message) => {
    expect(WEB3MODAL_API_LOAD_FAILED_PATTERN.test(message)).toBe(false)
  })
})

describe('RESIZE_OBSERVER_LOOP_PATTERN', () => {
  it.each([
    'ResizeObserver loop limit exceeded',
    'ResizeObserver loop completed with undelivered notifications.',
  ])('matches %s', (message) => {
    expect(RESIZE_OBSERVER_LOOP_PATTERN.test(message)).toBe(true)
  })

  it.each([
    'ResizeObserver is not defined',
    'Failed to execute \'observe\' on \'ResizeObserver\': parameter 1 is not of type \'Element\'.',
    'ResizeObserver loop limit exceeded while measuring tabs',
    'Reader failed: ResizeObserver loop limit exceeded',
  ])('keeps %s', (message) => {
    expect(RESIZE_OBSERVER_LOOP_PATTERN.test(message)).toBe(false)
  })
})

describe('METAMASK_INVALID_UNLOCK_STATE_LOG', () => {
  it('matches the malformed unlock notification', () => {
    const message = 'MetaMask: Received invalid isUnlocked parameter. Please report this bug.'
    expect(METAMASK_INVALID_UNLOCK_STATE_LOG.test(message)).toBe(true)
  })

  it.each([
    'MetaMask: Received invalid accounts parameter. Please report this bug.',
    'MetaMask: \'eth_accounts\' unexpectedly updated accounts. Please report this bug.',
    'MetaMask - RPC Error: User rejected the request.',
    'Login failed: MetaMask: Received invalid isUnlocked parameter. Please report this bug.',
  ])('keeps %s', (message) => {
    expect(METAMASK_INVALID_UNLOCK_STATE_LOG.test(message)).toBe(false)
  })
})

describe('getIsNativePostMessageAccessError', () => {
  function createEvent(type: string, topFunction: string) {
    return {
      exception: {
        values: [{
          type,
          stacktrace: { frames: [{ function: 'o.load' }, { function: topFunction }] },
        }],
      },
    }
  }

  it('drops InvalidAccessError thrown by native postMessage', () => {
    expect(getIsNativePostMessageAccessError(createEvent('InvalidAccessError', 'postMessage'))).toBe(true)
  })

  it.each([
    ['InvalidAccessError', 'subtle.importKey'],
    ['TypeError', 'postMessage'],
    ['DataCloneError', 'postMessage'],
  ])('keeps %s thrown by %s', (type, topFunction) => {
    expect(getIsNativePostMessageAccessError(createEvent(type, topFunction))).toBe(false)
  })

  it('keeps an event without exception', () => {
    expect(getIsNativePostMessageAccessError({})).toBe(false)
  })
})

describe('getIsInjectedScriptEvalError', () => {
  const CSP_MESSAGE = 'Refused to evaluate a string as JavaScript because \'unsafe-eval\' or \'trusted-types-eval\' is not an allowed source of script in the following Content Security Policy directive: "script-src \'self\' https:".'
  const nativeFrame = { function: 'eval', filename: '[native code]' }

  function createEvent({ type = 'EvalError', value = CSP_MESSAGE, frames = [nativeFrame] } = {}) {
    return { exception: { values: [{ type, value, stacktrace: { frames } }] } }
  }

  it('drops a refused eval whose stack is all native code', () => {
    expect(getIsInjectedScriptEvalError(createEvent())).toBe(true)
  })

  it.each([
    ['called from our bundle', { frames: [{ function: 'run', filename: 'https://3ook.com/_nuxt/entry.js' }, nativeFrame] }],
    ['called from an inline script', { frames: [{ function: '?', filename: 'https://3ook.com/about' }, nativeFrame] }],
    ['without stack frames', { frames: [] }],
    ['with another message', { value: 'Invalid eval' }],
    ['of another type', { type: 'TypeError' }],
  ])('keeps an error %s', (_, overrides) => {
    expect(getIsInjectedScriptEvalError(createEvent(overrides))).toBe(false)
  })

  it('keeps an event without exception', () => {
    expect(getIsInjectedScriptEvalError({})).toBe(false)
  })
})

describe('normalizeCapturedExceptionMessage', () => {
  it('collapses epub-ts Range logs that differ only by DOM offset', () => {
    const build = (offset: number) =>
      `setting end offset to start container length failed IndexSizeError: Failed to execute 'setEnd' on 'Range': There is no child at offset ${offset}.`
    const normalized = [2, 3, 117].map(o => normalizeCapturedExceptionMessage(build(o)))
    expect(new Set(normalized).size).toBe(1)
    expect(normalized[0]).toContain('There is no child at offset <offset>.')
  })

  it('leaves unrelated messages untouched', () => {
    const message = 'TypeError: Failed to fetch'
    expect(normalizeCapturedExceptionMessage(message)).toBe(message)
  })
})

describe('getStableExceptionFingerprint', () => {
  // Production reported the same stall both bare and Error-prefixed; the stacks
  // differed, so only the value can group them.
  it('gives both reported shapes of the native stall one fingerprint', () => {
    const bare = getStableExceptionFingerprint([{ value: 'Playback stuck' }])
    expect(bare).toBeTruthy()
    expect(getStableExceptionFingerprint([{ value: 'Error: Playback stuck' }])).toBe(bare)
  })

  it('reads past a leading exception in the list', () => {
    expect(getStableExceptionFingerprint([
      { value: 'TypeError: Failed to fetch' },
      { value: 'Playback stuck' },
    ])).toBeTruthy()
  })

  // One unsupported-source fault, as production spelled it across our wrapper,
  // Chromium's demuxer text, the play() rejection and the stall watchdog.
  it('gives every reported spelling of a media load failure one fingerprint', () => {
    const fingerprints = [
      'MediaError MEDIA_ERR_SRC_NOT_SUPPORTED',
      'MediaError MEDIA_ERR_SRC_NOT_SUPPORTED: MEDIA_ELEMENT_ERROR: Format error',
      'MediaError MEDIA_ERR_NETWORK: PipelineStatus::PIPELINE_ERROR_READ: FFmpegDemuxer: data source error',
      'MEDIA_ELEMENT_ERROR: Format error',
      'NotSupportedError: Failed to load because no supported source was found.',
      'NotSupportedError',
      'STUCK_TIMEOUT',
    ].map(value => getStableExceptionFingerprint([{ value }]))
    expect(new Set(fingerprints).size).toBe(1)
    expect(fingerprints[0]).toBeTruthy()
  })

  it('keeps the native stall ahead of a media failure', () => {
    const stall = getStableExceptionFingerprint([{ value: 'Playback stuck' }])
    expect(getStableExceptionFingerprint([
      { value: 'MediaError MEDIA_ERR_NETWORK' },
      { value: 'Playback stuck' },
    ])).toBe(stall)
  })

  it.each([
    { value: 'TypeError: Cannot read properties of undefined' },
    // Matched whole, so an unrelated DOM NotSupportedError keeps its own issue.
    { value: 'NotSupportedError: CSS.registerProperty failed' },
    {},
  ])('leaves unrelated exceptions on PostHog\'s own fingerprint: %s', (exception) => {
    expect(getStableExceptionFingerprint([exception])).toBeUndefined()
  })

  it('handles an empty exception list', () => {
    expect(getStableExceptionFingerprint([])).toBeUndefined()
  })

  // The three production issues for one query-less route: WebKit and Chromium
  // word the drop differently, and the same wording forked again on the stack.
  it('gives one route one fingerprint across browser wording and stack', () => {
    const fingerprints = [
      '[GET] "/api/store/for-you": <no response> Load failed',
      '[GET] "/api/store/for-you": <no response> Failed to fetch',
      '[GET] "/api/store/for-you": <no response> Fetch is aborted',
    ].map(value => getStableExceptionFingerprint([{ value }]))
    expect(new Set(fingerprints).size).toBe(1)
    expect(fingerprints[0]).toBeTruthy()
  })

  it('collapses a route whose query string carries the NFT class id', () => {
    const build = (nftClassId: string) =>
      `[GET] "/api/book-list?nft_class_id=${nftClassId}&price_index=0": <no response> Load failed`
    expect(getStableExceptionFingerprint([{ value: build('0x0cbf57dab1e90953d6d8fd0d195199d774627e4a') }]))
      .toBe(getStableExceptionFingerprint([{ value: build('0x5c5623cc312dcd36ca869444e91b95ff5238f1b0') }]))
  })

  it('collapses an address that sits in the path', () => {
    const build = (nftClassId: string) =>
      `[GET] "https://api.like.co/likernft/book/purchase/${nftClassId}/messages": 502 `
    expect(getStableExceptionFingerprint([{ value: build('0x28e3c71f7e244508562b5ec0c0f1a980156ff582') }]))
      .toBe(getStableExceptionFingerprint([{ value: build('0xb1cc4739a501f74635e66b8199d54e0418b98ef3') }]))
  })

  // The rest of these compare keys to each other, so they would also pass a key
  // that dropped the route. Pin the shape once.
  it.each([
    ['[GET] "https://api.like.co/likernft/book/purchase/0x28e3c71f7e244508562b5ec0c0f1a980156ff582/messages": 502 ', 'fetch_get_api.like.co/likernft/book/purchase/<address>/messages_502'],
    ['[GET] "/api/store/search?q=%E5%A4%A7&limit=100": <no response> Failed to fetch', 'fetch_get_/api/store/search_no_response'],
  ])('builds the fingerprint from method, host, path and status: %s', (value, expected) => {
    expect(getStableExceptionFingerprint([{ value }])).toBe(expected)
  })

  it('groups a request wrapped in one of our own thrown errors', () => {
    const request = '[GET] "https://api.like.co/likernft/book/purchase/0x28e3c71f7e244508562b5ec0c0f1a980156ff582/messages": 502 '
    const wrapped = `Failed to fetch messages for NFT class 0x28e3c71f7e244508562b5ec0c0f1a980156ff582: FetchError: ${request}`
    const bare = request
    expect(getStableExceptionFingerprint([{ value: wrapped }]))
      .toBe(getStableExceptionFingerprint([{ value: bare }]))
  })

  // A 401 and a dropped connection on one route are different bugs.
  it('keeps statuses apart on the same route', () => {
    const route = '[GET] "/api/book-list?nft_class_id=0x0cbf57dab1e90953d6d8fd0d195199d774627e4a&price_index=0"'
    const noResponse = getStableExceptionFingerprint([{ value: `${route}: <no response> Load failed` }])
    const unauthorized = getStableExceptionFingerprint([{ value: `${route}: 401 ` }])
    expect(noResponse).toBeTruthy()
    expect(unauthorized).toBeTruthy()
    expect(noResponse).not.toBe(unauthorized)
  })

  it('keeps methods apart on the same route', () => {
    expect(getStableExceptionFingerprint([{ value: '[GET] "/api/register": <no response> Load failed' }]))
      .not.toBe(getStableExceptionFingerprint([{ value: '[POST] "/api/register": <no response> Load failed' }]))
  })

  it('leaves the native stall on its own fingerprint when both are present', () => {
    expect(getStableExceptionFingerprint([
      { value: '[GET] "/api/store/for-you": <no response> Load failed' },
      { value: 'Playback stuck' },
    ])).toBe(getStableExceptionFingerprint([{ value: 'Playback stuck' }]))
  })
})

describe('getIsLocalhostHostname', () => {
  it.each(['localhost', '127.0.0.1', '[::1]'])('treats %s as local', (hostname) => {
    expect(getIsLocalhostHostname(hostname)).toBe(true)
  })

  it('treats the production host as remote', () => {
    expect(getIsLocalhostHostname('3ook.com')).toBe(false)
  })
})
