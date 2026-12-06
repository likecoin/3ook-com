import { afterEach, describe, expect, it, vi } from 'vitest'
import { postToNative } from '~/utils/native-bridge'

afterEach(() => {
  delete window.ReactNativeWebView
  vi.restoreAllMocks()
})

describe('postToNative', () => {
  it('posts the serialized message to the native shell', () => {
    const postMessage = vi.fn()
    window.ReactNativeWebView = { postMessage }

    expect(postToNative({ type: 'identifyUser', userId: 'alice' })).toBe(true)
    expect(postMessage).toHaveBeenCalledWith(JSON.stringify({ type: 'identifyUser', userId: 'alice' }))
  })

  it('reports not posted outside the native WebView', () => {
    expect(postToNative({ type: 'identifyUser' })).toBe(false)
  })

  it('warns instead of throwing when the WebKit handler is gone', () => {
    const error = new TypeError('null is not an object')
    window.ReactNativeWebView = {
      postMessage: () => {
        throw error
      },
    }
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    expect(postToNative({ type: 'identifyUser' })).toBe(false)
    expect(warn).toHaveBeenCalledWith('[native-bridge] postMessage failed', 'identifyUser', error)
  })
})
