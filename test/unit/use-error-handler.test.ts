import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'

import useErrorHandler from '~/composables/use-error-handler'

const { mockOpen } = vi.hoisted(() => ({
  mockOpen: vi.fn(() => ({ result: Promise.resolve() })),
}))

mockNuxtImport('useAccountStore', () => () => ({ logout: vi.fn() }))
mockNuxtImport('useI18n', () => () => ({ t: (key: string) => key }))
mockNuxtImport('useOverlay', () => () => ({ create: () => ({ open: mockOpen }) }))

describe('useErrorHandler logging', () => {
  let consoleError: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
    mockOpen.mockClear()
  })

  it('logs an unhandled error', async () => {
    const { handleError } = useErrorHandler()
    await handleError(new Error('Something broke'))
    expect(consoleError).toHaveBeenCalledOnce()
    expect(mockOpen).toHaveBeenCalledOnce()
  })

  it('skips logging an error that opts out but still shows the modal', async () => {
    const { handleError } = useErrorHandler()
    await handleError(createError({
      statusCode: 504,
      message: 'Book file load timed out',
      data: { description: 'error_book_file_loading_failed', isLogError: false },
    }))
    expect(consoleError).not.toHaveBeenCalled()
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
    expect(consoleError).toHaveBeenCalledOnce()
  })
})
