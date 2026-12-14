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
  /** 1200x630 link preview in the pack's image folder; the site default is used without it. */
  ogImage?: string
  /** Shown as coming soon until packURL is set. */
  signal?: { packURL?: string }
}
