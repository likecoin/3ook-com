import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { useStripeConnectSessionAPI } from '~/composables/use-stripe-connect-session-api'
import { API_MAX_RETRIES } from '~~/shared/utils/fetch-retry'

const { mockFetch } = vi.hoisted(() => ({
  mockFetch: vi.fn(),
}))

mockNuxtImport('useLikeCoinSessionFetch', () => () => ({ value: mockFetch }))

beforeEach(() => {
  mockFetch.mockReset()
})

describe('fetchStripeConnectLoginLink', () => {
  it('posts to the login endpoint and opts into idempotent retries', () => {
    const { fetchStripeConnectLoginLink } = useStripeConnectSessionAPI()
    fetchStripeConnectLoginLink()
    const [url, options] = mockFetch.mock.calls[0]!
    expect(url).toBe('/likernft/book/user/connect/login')
    expect(options.method).toBe('POST')
    expect(options.retry).toBe(API_MAX_RETRIES)
  })
})

describe('createStripeConnectAccount', () => {
  it('does not opt into retries for the account creation POST', () => {
    const { createStripeConnectAccount } = useStripeConnectSessionAPI()
    createStripeConnectAccount()
    const [url, options] = mockFetch.mock.calls[0]!
    expect(url).toBe('/likernft/book/user/connect/new')
    expect(options.retry).toBeUndefined()
  })
})
