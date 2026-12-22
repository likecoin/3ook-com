import { FetchError } from 'ofetch'
import {
  CallExecutionError,
  ContractFunctionExecutionError,
  HttpRequestError,
  RawContractError,
  RpcRequestError,
  TimeoutError,
  erc721Abi,
  getContractError,
  type BaseError,
} from 'viem'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getIsNoResponseError, logRequestError } from '~/utils/error'

const url = 'https://base-mainnet.g.alchemy.com/v2/key'
const body = { method: 'eth_call' }

// The nesting readContract produces around whatever the transport threw.
function wrapAsContractError(cause: BaseError) {
  return getContractError(new CallExecutionError(cause, {}), {
    abi: erc721Abi,
    args: ['0x0000000000000000000000000000000000000001'],
    functionName: 'balanceOf',
  })
}

function createFetchErrorWithStatus(statusCode: number) {
  return Object.assign(new FetchError(`[GET] "/api/x": ${statusCode}`), { statusCode })
}

describe('getIsNoResponseError', () => {
  it.each([
    'Failed to fetch',
    'Load failed',
    'NetworkError when attempting to fetch resource.',
  ])('matches an ofetch request rejected with "%s"', (message) => {
    const cause = new TypeError(message)
    expect(getIsNoResponseError(new FetchError(`[GET] "/api/x": <no response> ${message}`, { cause }))).toBe(true)
  })

  it('matches an ofetch request aborted before a response', () => {
    const cause = new DOMException('Fetch is aborted', 'AbortError')
    expect(getIsNoResponseError(new FetchError('[GET] "/api/x": <no response> Fetch is aborted', { cause }))).toBe(true)
  })

  it.each([404, 500, 504])('does not match an HTTP %i response', (statusCode) => {
    expect(getIsNoResponseError(createFetchErrorWithStatus(statusCode))).toBe(false)
  })

  it.each([
    'Failed to fetch',
    'Load failed (base-mainnet.g.alchemy.com)',
    'NetworkError when attempting to fetch resource.',
  ])('matches a contract read whose nested cause is "%s"', (message) => {
    const error = wrapAsContractError(new HttpRequestError({ body, cause: new TypeError(message), url }))
    expect(error).toBeInstanceOf(ContractFunctionExecutionError)
    expect(getIsNoResponseError(error)).toBe(true)
  })

  it('matches a contract read that timed out', () => {
    expect(getIsNoResponseError(wrapAsContractError(new TimeoutError({ body, url })))).toBe(true)
  })

  it('does not match a contract read answered with an HTTP error', () => {
    const error = new HttpRequestError({ body, details: 'Gateway timeout', status: 504, url })
    expect(getIsNoResponseError(wrapAsContractError(error))).toBe(false)
  })

  it('does not match a contract read answered with an unreadable body', () => {
    const error = new HttpRequestError({ body, cause: new SyntaxError('Unexpected token \'i\', "timeout" is not valid JSON'), url })
    expect(getIsNoResponseError(wrapAsContractError(error))).toBe(false)
  })

  it('does not match an RPC error that mentions a timeout', () => {
    const error = new RpcRequestError({ body, error: { code: -32000, message: 'execution timeout' }, url })
    expect(getIsNoResponseError(wrapAsContractError(error))).toBe(false)
  })

  it('does not match a revert whose reason mentions a timeout', () => {
    const error = new RpcRequestError({ body, error: { code: 3, message: 'execution reverted: timeout' }, url })
    expect(getIsNoResponseError(wrapAsContractError(error))).toBe(false)
  })

  it('does not match a revert inside a multicall', () => {
    expect(getIsNoResponseError(wrapAsContractError(new RawContractError({ data: '0x' })))).toBe(false)
  })

  it('does not match a failed chunk import', () => {
    const error = new TypeError('Failed to fetch dynamically imported module: https://3ook.com/_nuxt/x.js')
    expect(getIsNoResponseError(error)).toBe(false)
  })

  it('stops at a circular cause', () => {
    const inner = new Error('inner')
    const outer = new Error('outer', { cause: inner })
    inner.cause = outer
    expect(getIsNoResponseError(outer)).toBe(false)
  })

  it.each([undefined, null, 'Failed to fetch', {}])('does not match the non-error %s', (value) => {
    expect(getIsNoResponseError(value)).toBe(false)
  })
})

describe('logRequestError', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it.each([
    { name: 'no response', error: new FetchError('[GET] "/api/x": <no response> Failed to fetch'), isWarning: true },
    { name: 'a 500 response', error: createFetchErrorWithStatus(500), isWarning: false },
  ])('logs $name at the right level', ({ error, isWarning }) => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    logRequestError('Failed:', error)
    expect(isWarning ? warnSpy : errorSpy).toHaveBeenCalledWith('Failed:', error)
    expect(isWarning ? errorSpy : warnSpy).not.toHaveBeenCalled()
  })
})
