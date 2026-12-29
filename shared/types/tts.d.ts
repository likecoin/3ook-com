declare interface TTSSegment {
  id: string
  text: string
  sectionIndex: number
  elementIndex?: number
  cfi?: string
  // Starts a chapter or sits next to a heading, so playback pauses before it.
  hasPauseBefore?: boolean
  audioSrc?: string
}

declare interface TTSSampleAttribution {
  text: string
  nftClassId?: string
}

declare interface TTSSample {
  id: string
  title: string
  description: string
  segments: TTSSegment[]
  language: string
  languageVoice: string
  avatarSrc: string
  isAffiliateExclusive?: boolean
  affiliateExclusiveBadgeText?: string
  attribution?: TTSSampleAttribution
}
