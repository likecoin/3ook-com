import { afterEach, describe, expect, it, vi } from 'vitest'
import { saveAs } from '~/utils/file'

afterEach(() => {
  vi.restoreAllMocks()
  delete window.ReactNativeWebView
})

describe('saveAs in the native WebView', () => {
  it('hands the file to the native shell', async () => {
    const postMessage = vi.fn()
    window.ReactNativeWebView = { postMessage }

    await saveAs(new Blob(['hello']), 'hello.txt')

    expect(JSON.parse(postMessage.mock.calls[0]![0] as string)).toMatchObject({ type: 'fileDownloadData', filename: 'hello.txt' })
  })

  it('rejects when posting to native throws', async () => {
    window.ReactNativeWebView = {
      postMessage: () => {
        throw new TypeError('null is not an object')
      },
    }
    vi.spyOn(console, 'warn').mockImplementation(() => {})

    await expect(saveAs(new Blob(['hello']), 'hello.txt')).rejects.toThrow('Failed to post to native')
  })
})
