export function useTTSPlayingState() {
  const isPlaying = useState('tts-playing', () => false)
  // Also true while the next segment loads, when playing briefly drops between segments.
  const isActive = useState('tts-active', () => false)
  return { isTTSPlaying: isPlaying, isTTSActive: isActive }
}
