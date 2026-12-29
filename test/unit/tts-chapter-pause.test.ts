import { describe, expect, it, vi } from 'vitest'
import { TTS_CHAPTER_PAUSE_SRC, withTTSChapterPauses } from '~/utils/tts-chapter-pause'
import { isTTSHeadingBlock } from '~/utils/tts-epub'

type Handlers = Partial<TTSAudioPlayerEvents>

function setup(startIndex = 0) {
  const handlers: Handlers = {}
  const inner = {
    load: vi.fn(),
    skipTo: vi.fn(),
    getWarmRunway: vi.fn(() => 0),
    on: (event: keyof TTSAudioPlayerEvents, handler: never) => { handlers[event] = handler },
  }
  const player = withTTSChapterPauses(inner as unknown as TTSAudioPlayer)
  const trackChanged = vi.fn()
  const ended = vi.fn()
  const error = vi.fn()
  player.on('trackChanged', trackChanged)
  player.on('ended', ended)
  player.on('error', error)
  // Tracks: 0 = a, 1 = pause, 2 = b, 3 = c
  player.load({
    segments: [
      { id: 'a', text: 'A', sectionIndex: 0, hasPauseBefore: true },
      { id: 'b', text: 'B', sectionIndex: 1, hasPauseBefore: true },
      { id: 'c', text: 'C', sectionIndex: 1 },
    ],
    getAudioSrc: segment => segment.audioSrc ?? segment.id,
    startIndex,
    rate: 1,
    metadata: { bookTitle: '', authorName: '', coverUrl: '' },
  })
  return { inner, handlers, player, trackChanged, ended, error }
}

describe('withTTSChapterPauses', () => {
  it('queues silence before marked segments but not before the first', () => {
    const { inner } = setup(1)
    const { segments, startIndex } = inner.load.mock.calls[0]![0]
    expect(segments.map((s: TTSSegment) => s.audioSrc ?? s.id)).toEqual(['a', TTS_CHAPTER_PAUSE_SRC, 'b', 'c'])
    expect(startIndex).toBe(2)
  })

  it('goes straight to the segment on a manual skip', () => {
    const { inner, player } = setup()
    player.skipTo(1)
    expect(inner.skipTo).toHaveBeenCalledWith(2)
  })

  it('plays the pause before reporting a segment as ended', () => {
    const { inner, handlers, ended } = setup()
    handlers.ended!()
    expect(inner.skipTo).toHaveBeenCalledWith(1)
    expect(ended).not.toHaveBeenCalled()
    handlers.ended!()
    expect(ended).toHaveBeenCalledOnce()
  })

  it('reports segment indexes, and the segment before a pause on a resync', () => {
    const { handlers, trackChanged } = setup()
    handlers.trackChanged!(1)
    expect(trackChanged).not.toHaveBeenCalled()
    handlers.trackChanged!(1, { isResync: true })
    expect(trackChanged).toHaveBeenLastCalledWith(0, { isResync: true })
    handlers.trackChanged!(3)
    expect(trackChanged).toHaveBeenLastCalledWith(2, undefined)
  })

  it('counts only speech in the warm runway', () => {
    const { inner, handlers, player } = setup()
    inner.getWarmRunway.mockReturnValue(2)
    expect(player.getWarmRunway()).toBe(1)
    handlers.trackChanged!(1)
    expect(player.getWarmRunway()).toBe(2)
    inner.getWarmRunway.mockReturnValue(9)
    expect(player.getWarmRunway()).toBe(2)
  })

  it('skips a pause that fails to load', () => {
    const { inner, handlers, error } = setup()
    handlers.trackChanged!(1)
    handlers.error!('Playback failed')
    expect(inner.skipTo).toHaveBeenCalledWith(2)
    expect(error).not.toHaveBeenCalled()
    handlers.error!('Playback failed')
    expect(error).toHaveBeenCalledOnce()
  })
})

describe('isTTSHeadingBlock', () => {
  const block = (html: string) => {
    const doc = new DOMParser().parseFromString(`<html xmlns="http://www.w3.org/1999/xhtml"><body>${html}</body></html>`, 'application/xhtml+xml')
    const element = doc.querySelector('.t')!
    return { element, text: element.textContent! }
  }

  it.each(['<h2 class="t">序</h2>', '<h1><p class="t">序</p></h1>', '<p class="t">三</p>', '<p class="t"> 第十二章 </p>'])('accepts %s', (html) => {
    expect(isTTSHeadingBlock(block(html))).toBe(true)
  })

  it.each(['<p class="t">三個人走過。</p>', '<p class="t">12</p>', '<h4 class="t">小節</h4>'])('rejects %s', (html) => {
    expect(isTTSHeadingBlock(block(html))).toBe(false)
  })
})
