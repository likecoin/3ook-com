import type { StickerPack, StickerPackManifest } from '~~/shared/types/sticker-pack'

export function createStickerPack(
  manifest: Partial<StickerPackManifest> & Pick<StickerPackManifest, 'identifier'>,
  overrides: Partial<Omit<StickerPack, 'manifest'>> = {},
): StickerPack {
  return {
    manifest: {
      name: manifest.identifier,
      publisher: '3ook.com',
      trayImage: 'tray.png',
      animated: false,
      imageDataVersion: '1',
      stickers: [],
      ...manifest,
    },
    isListed: true,
    ...overrides,
  }
}
