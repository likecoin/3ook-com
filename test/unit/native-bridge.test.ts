import { afterEach, describe, expect, it, vi } from 'vitest'
import { postToNative, requestNativeClearWebViewCache } from '~/utils/native-bridge'

function stubThrowingBridge() {
  window.ReactNativeWebView = {
    postMessage: () => {
      throw new TypeError('null is not an object')
    },
  }
  return vi.spyOn(console, 'warn').mockImplementation(() => {})
}

afterEach(() => {
  delete window.ReactNativeWebView
  delete window.__nativeBridge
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
    const warn = stubThrowingBridge()

    expect(postToNative({ type: 'identifyUser' })).toBe(false)
    expect(warn).toHaveBeenCalledWith('[native-bridge] postMessage failed', 'identifyUser', expect.any(TypeError))
  })
})

describe('requestNativeClearWebViewCache', () => {
  it('reports failure when posting to native throws', () => {
    stubThrowingBridge()
    window.__nativeBridge = { features: ['clearWebViewCache'] }

    expect(requestNativeClearWebViewCache()).toBe(false)
  })
})
