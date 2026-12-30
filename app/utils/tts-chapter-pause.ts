// A real silent file rather than a timer: phones suspend page scripts while the
// screen is locked, and only audio keeps the queue moving there.
export const TTS_CHAPTER_PAUSE_SRC = '/tts-silence.mp3'

/**
 * Plays a silent track before every segment marked `hasPauseBefore`. Callers
 * keep seeing plain segment indexes; the silent tracks stay inside this wrapper.
 */
export function withTTSChapterPauses(player: TTSAudioPlayer): TTSAudioPlayer {
  // Both directions, since players report track indexes and callers segment ones.
  let trackToSegment: number[] = []
  let segmentToTrack: number[] = []
  let currentTrack = 0

  const isPauseTrack = (track: number) => {
    const segment = trackToSegment[track]
    return segment !== undefined && segmentToTrack[segment] !== track
  }

  function skipToTrack(track: number) {
    currentTrack = track
    player.skipTo(track)
  }

  return {
    ...player,
    load(options) {
      const tracks: TTSSegment[] = []
      trackToSegment = []
      segmentToTrack = []
      options.segments.forEach((segment, index) => {
        if (segment.hasPauseBefore && index > 0) {
          trackToSegment.push(index)
          tracks.push({
            id: `${segment.id}-pause`,
            text: '',
            sectionIndex: segment.sectionIndex,
            audioSrc: TTS_CHAPTER_PAUSE_SRC,
          })
        }
        segmentToTrack.push(tracks.length)
        trackToSegment.push(index)
        tracks.push(segment)
      })
      currentTrack = segmentToTrack[options.startIndex] ?? options.startIndex
      player.load({ ...options, segments: tracks, startIndex: currentTrack })
    },
    skipTo: index => skipToTrack(segmentToTrack[index] ?? index),
    // Speech only: silence in the runway is nothing a dropout can be ridden out on.
    getWarmRunway() {
      const warmedThrough = Math.min(currentTrack + player.getWarmRunway(), trackToSegment.length - 1)
      let runway = 0
      for (let track = currentTrack + 1; track <= warmedThrough; track++) {
        if (!isPauseTrack(track)) runway++
      }
      return runway
    },
    on(event, handler) {
      if (event === 'trackChanged') {
        const onTrackChanged = handler as TTSAudioPlayerEvents['trackChanged']
        player.on('trackChanged', (track, meta) => {
          currentTrack = track
          const segment = trackToSegment[track] ?? track
          if (!isPauseTrack(track)) return onTrackChanged(segment, meta)
          // The highlight waits for speech. A resync still has to say where
          // background playback got to: the segment before, the last one heard.
          if (meta?.isResync) onTrackChanged(segment - 1, meta)
        })
      }
      else if (event === 'ended') {
        const onEnded = handler as TTSAudioPlayerEvents['ended']
        player.on('ended', () => {
          // The web player leaves advancing to its caller, who knows no pauses.
          if (isPauseTrack(currentTrack + 1)) skipToTrack(currentTrack + 1)
          else onEnded()
        })
      }
      else if (event === 'error') {
        const onError = handler as TTSAudioPlayerEvents['error']
        player.on('error', (error) => {
          // A pause that fails to load is not worth stopping the book for.
          if (isPauseTrack(currentTrack)) skipToTrack(currentTrack + 1)
          else onError(error)
        })
      }
      else {
        player.on(event, handler)
      }
    },
  }
}
