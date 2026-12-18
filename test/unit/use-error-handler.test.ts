import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import useErrorHandler from '~/composables/use-error-handler'

const { mockOpen } = vi.hoisted(() => ({
  mockOpen: vi.fn(),
}))

mockNuxtImport('useI18n', () => () => ({ t: (key: string) => key }))
mockNuxtImport('useLocaleRoute', () => () => (route: unknown) => route)
mockNuxtImport('useAccountStore', () => () => ({ logout: vi.fn() }))
mockNuxtImport('useOverlay', () => () => ({
  create: () => ({ open: mockOpen }),
}))

let errorSpy: ReturnType<typeof vi.spyOn>
let warnSpy: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  mockOpen.mockReset()
  mockOpen.mockReturnValue({ result: Promise.resolve() })
  errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  errorSpy.mockRestore()
  warnSpy.mockRestore()
})

describe('handleError', () => {
  it('logs a no-response fetch failure as a warning and shows the network message', async () => {
    const { handleError } = useErrorHandler()
    const error = new Error('[POST] "https://api.like.co/likernft/book/user/connect/login": <no response> Failed to fetch')
    await handleError(error, { title: 'Failed' })
    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).toHaveBeenCalledWith(error)
    const [modalProps] = mockOpen.mock.calls[0]!
    expect(modalProps.title).toBe('Failed')
    expect(modalProps.description).toBe('error_network_error')
    expect(modalProps.rawMessage).toBe('')
  })

  it('still logs a timeout that came back with an HTTP status as an error', async () => {
    const { handleError } = useErrorHandler()
    const error = Object.assign(new Error('[POST] "https://api.like.co/x": 504 Gateway Timeout'), { statusCode: 504 })
    await handleError(error)
    expect(errorSpy).toHaveBeenCalledWith(error)
    expect(warnSpy).not.toHaveBeenCalled()
  })

  it('still logs an API error with a response as an error', async () => {
    const { handleError } = useErrorHandler()
    const error = new Error('USER_NOT_COMPLETED_ONBOARD')
    await handleError(error)
    expect(errorSpy).toHaveBeenCalledWith(error)
    expect(warnSpy).not.toHaveBeenCalled()
  })

  it('shows a status-code handler message without logging', async () => {
    const { handleError } = useErrorHandler()
    const error = Object.assign(new Error('[POST] "https://api.like.co/likernft/book/purchase/0x1/new": 429'), { statusCode: 429 })
    await handleError(error, {
      customHandlerMap: { 429: { description: 'error_purchase_too_many_requests' } },
    })
    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
    expect(mockOpen).toHaveBeenCalledWith(expect.objectContaining({
      description: 'error_purchase_too_many_requests',
      rawMessage: '',
    }))
  })
})

describe('handleError isLogError opt-out', () => {
  it('skips logging an error that opts out but still shows the modal', async () => {
    const { handleError } = useErrorHandler()
    await handleError(createError({
      statusCode: 504,
      message: 'Book file load timed out',
      data: { description: 'error_book_file_loading_failed', isLogError: false },
    }))
    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
    expect(mockOpen).toHaveBeenCalledWith(expect.objectContaining({
      description: 'error_book_file_loading_failed',
    }))
  })

  it('lets a custom handler log an error that opts out', async () => {
    const { handleError } = useErrorHandler()
    await handleError(createError({
      message: 'EVM_RPC_UNAVAILABLE',
      data: { isLogError: false },
    }), {
      customHandlerMap: { EVM_RPC_UNAVAILABLE: { description: 'unavailable', isLogError: true } },
    })
    expect(errorSpy).toHaveBeenCalledOnce()
  })
})
