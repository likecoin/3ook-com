import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { useWhatsAppStickers } from '~/composables/use-whatsapp-stickers'

const postMessage = vi.fn()
const mountedWrappers: { unmount: () => void }[] = []

function getSent() {
  return postMessage.mock.calls.map(([message]) => JSON.parse(message as string))
}

function sendResult(detail: Record<string, unknown>) {
  window.dispatchEvent(new CustomEvent('nativeBridgeEvent', {
    detail: { type: 'whatsappStickerPackResult', ...detail },
  }))
}

async function mountComposable() {
  let result!: ReturnType<typeof useWhatsAppStickers>
  const wrapper = await mountSuspended(defineComponent({
    setup() {
      result = useWhatsAppStickers()
      return () => h('div')
    },
  }))
  mountedWrappers.push(wrapper)
  await nextTick()
  return { wrapper, ...result }
}

describe('useWhatsAppStickers', () => {
  beforeEach(() => {
    postMessage.mockClear()
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('3ook-com-app/1.3.5 (iOS 18.0) Build/1')
    window.ReactNativeWebView = { postMessage }
    window.__nativeBridge = { features: ['whatsappStickers'] }
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
    mountedWrappers.splice(0).forEach(wrapper => wrapper.unmount())
    delete window.ReactNativeWebView
    delete window.__nativeBridge
  })

  it('posts the request with type, requestId and manifest URL', async () => {
    const { addPack, isSupported } = await mountComposable()
    expect(isSupported.value).toBe(true)

    const promise = addPack('test')
    const [message] = getSent()
    expect(message.type).toBe('addWhatsAppStickerPack')
    expect(message.manifestUrl).toBe('https://3ook.com/sticker-packs/test/manifest.json')
    expect(typeof message.requestId).toBe('string')
    expect(message.requestId.length).toBeGreaterThan(0)

    sendResult({ requestId: message.requestId, status: 'handedOff' })
    await expect(promise).resolves.toEqual({ status: 'handedOff' })
  })

  it('encodes the pack ID in the manifest URL', async () => {
    const { addPack } = await mountComposable()
    addPack('a/b c')
    expect(getSent()[0].manifestUrl).toBe('https://3ook.com/sticker-packs/a%2Fb%20c/manifest.json')
  })

  it.each([
    [{ status: 'handedOff' }, { status: 'handedOff' }],
    [{ status: 'added' }, { status: 'added' }],
    [{ status: 'cancelled' }, { status: 'cancelled' }],
    [
      { status: 'error', code: 'download_failed', message: 'boom' },
      { status: 'error', code: 'download_failed', message: 'boom' },
    ],
  ])('returns %o as is', async (detail, expected) => {
    const { addPack, isPending } = await mountComposable()
    const promise = addPack('test')
    expect(isPending.value).toBe(true)
    sendResult({ requestId: getSent()[0].requestId, ...detail })

    await expect(promise).resolves.toEqual(expected)
    expect(isPending.value).toBe(false)
  })

  it('ignores a result with a different requestId', async () => {
    const { addPack, isPending } = await mountComposable()
    const promise = addPack('test')
    const { requestId } = getSent()[0]

    sendResult({ requestId: 'stale', status: 'added' })
    expect(isPending.value).toBe(true)

    sendResult({ requestId, status: 'cancelled' })
    await expect(promise).resolves.toEqual({ status: 'cancelled' })
  })

  it('answers busy to a second call and posts only one message', async () => {
    const { addPack } = await mountComposable()
    const first = addPack('test')
    const second = await addPack('test')

    expect(second).toMatchObject({ status: 'error', code: 'busy' })
    expect(postMessage).toHaveBeenCalledTimes(1)

    sendResult({ requestId: getSent()[0].requestId, status: 'added' })
    await first
  })

  it('times out after 5 visible minutes with an unknown error', async () => {
    vi.useFakeTimers()
    const { addPack, isPending } = await mountComposable()
    const promise = addPack('test')

    await vi.advanceTimersByTimeAsync(5 * 60 * 1000 - 1)
    expect(isPending.value).toBe(true)
    await vi.advanceTimersByTimeAsync(1)

    await expect(promise).resolves.toMatchObject({ status: 'error', code: 'unknown' })
    expect(isPending.value).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does not count time spent in WhatsApp towards the timeout', async () => {
    vi.useFakeTimers()
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    const { addPack } = await mountComposable()
    const promise = addPack('test')

    await vi.advanceTimersByTimeAsync(10 * 60 * 1000)
    visibility.mockReturnValue('visible')
    await vi.advanceTimersByTimeAsync(1000)
    sendResult({ requestId: getSent()[0].requestId, status: 'handedOff' })

    await expect(promise).resolves.toEqual({ status: 'handedOff' })
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does not count a clock jump from suspended timers towards the timeout', async () => {
    vi.useFakeTimers()
    const { addPack } = await mountComposable()
    const promise = addPack('test')

    vi.setSystemTime(Date.now() + 10 * 60 * 1000)
    await vi.advanceTimersByTimeAsync(1000)
    sendResult({ requestId: getSent()[0].requestId, status: 'handedOff' })

    await expect(promise).resolves.toEqual({ status: 'handedOff' })
  })

  it('settles as unknown when posting to native throws', async () => {
    vi.useFakeTimers()
    postMessage.mockImplementationOnce(() => {
      throw new Error('bridge is gone')
    })
    const { addPack, isPending } = await mountComposable()

    await expect(addPack('test')).resolves.toEqual({ status: 'error', code: 'unknown', message: 'bridge is gone' })
    expect(isPending.value).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('answers unsupported without posting when the capability is missing', async () => {
    window.__nativeBridge = { features: [] }
    const { addPack, isSupported } = await mountComposable()

    expect(isSupported.value).toBe(false)
    await expect(addPack('test')).resolves.toMatchObject({ status: 'error', code: 'unsupported' })
    expect(postMessage).not.toHaveBeenCalled()
  })

  it('answers unsupported in third-party WebView', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')
    const { addPack, isSupported } = await mountComposable()

    expect(isSupported.value).toBe(false)
    await expect(addPack('test')).resolves.toMatchObject({ status: 'error', code: 'unsupported' })
    expect(postMessage).not.toHaveBeenCalled()
  })

  it('treats an unknown status as an unknown error', async () => {
    const { addPack } = await mountComposable()
    const promise = addPack('test')
    sendResult({ requestId: getSent()[0].requestId, status: 'weird' })

    await expect(promise).resolves.toMatchObject({ status: 'error', code: 'unknown' })
  })

  it('drops an unrecognized error code', async () => {
    const { addPack } = await mountComposable()
    const promise = addPack('test')
    sendResult({ requestId: getSent()[0].requestId, status: 'error', code: 'nope' })

    await expect(promise).resolves.toMatchObject({ status: 'error', code: 'unknown' })
  })

  it('settles as unknown on unmount, clears the timer and ignores later results', async () => {
    vi.useFakeTimers()
    const { addPack, wrapper, isPending } = await mountComposable()
    const promise = addPack('test')
    const { requestId } = getSent()[0]

    wrapper.unmount()
    sendResult({ requestId, status: 'added' })

    await expect(promise).resolves.toMatchObject({ status: 'error', code: 'unknown' })
    expect(isPending.value).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('falls back when crypto.randomUUID is missing', async () => {
    const original = crypto.randomUUID
    // @ts-expect-error simulating an old WebView
    crypto.randomUUID = undefined
    try {
      const { addPack } = await mountComposable()
      addPack('a')
      expect(getSent()[0].requestId).toEqual(expect.any(String))
      expect(getSent()[0].requestId.length).toBeGreaterThan(0)
    }
    finally {
      crypto.randomUUID = original
    }
  })

  it('uses a unique requestId per call', async () => {
    const { addPack } = await mountComposable()
    const first = addPack('a')
    sendResult({ requestId: getSent()[0].requestId, status: 'added' })
    await first
    addPack('a')

    expect(getSent()[0].requestId).not.toBe(getSent()[1].requestId)
  })
})
