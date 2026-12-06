import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useNativeAudioPlayer } from '~/composables/use-native-audio-player'

const postMessage = vi.fn()

function load(player: TTSAudioPlayer) {
  player.load({
    segments: [{ id: 's1', text: 'Hello', sectionIndex: 0 }],
    getAudioSrc: () => '/audio/s1.mp3',
    startIndex: 0,
    rate: 1,
    metadata: { bookTitle: '', authorName: '', coverUrl: '' },
  })
}

describe('useNativeAudioPlayer when posting to native throws', () => {
  beforeEach(() => {
    postMessage.mockReset()
    window.ReactNativeWebView = { postMessage }
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
    delete window.ReactNativeWebView
  })

  it('throws from load so the caller can switch text-to-speech off', () => {
    postMessage.mockImplementation(() => {
      throw new TypeError('null is not an object')
    })
    const player = useNativeAudioPlayer(ref(true))

    expect(() => load(player)).toThrow('Failed to post to native')
    expect(player.resume()).toBe(false)
  })

  it('reports a failed resume so the caller falls back to a full load', () => {
    const player = useNativeAudioPlayer(ref(true))
    load(player)
    postMessage.mockImplementation(() => {
      throw new TypeError('null is not an object')
    })

    expect(player.resume()).toBe(false)
  })
})
