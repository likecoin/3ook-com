export interface StickerPackSticker {
  image: string
  emojis: string[]
  accessibilityText?: string
}

export interface StickerPackManifest {
  identifier: string
  name: string
  publisher: string
  trayImage: string
  animated: boolean
  imageDataVersion: string
  publisherWebsite?: string
  privacyPolicyWebsite?: string
  licenseAgreementWebsite?: string
  stickers: StickerPackSticker[]
}

export interface StickerPack {
  manifest: StickerPackManifest
  isListed: boolean
  libraryPath?: string
  /** Shown as coming soon until packURL is set. */
  signal?: { packURL?: string }
}
