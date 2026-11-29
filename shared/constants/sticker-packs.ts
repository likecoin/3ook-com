import type { StickerPack, StickerPackManifest } from '../types/sticker-pack'
import testManifest from '../sticker-packs/test.json'

// The app sends store links to an external browser, so packs link only to the library.
export const STICKER_PACK_LIBRARY_PATH_REGEX = /^\/library(?:[/?#]|$)/

// no-transform keeps Cloudflare Polish from re-encoding images,
// which WhatsApp would then refuse.
export const STICKER_PACK_CACHE_CONTROL = 'public, max-age=300, no-transform'

// Manifests live in shared/sticker-packs/<id>.json, images in public/sticker-packs/<id>/;
// the manifest route serves the same JSON.
export const stickerPacks: StickerPack[] = [
  { manifest: testManifest as StickerPackManifest, isListed: false },
]

export function getStickerPack(id: string): StickerPack | undefined {
  return stickerPacks.find(p => p.manifest.identifier === id)
}

export function getListedStickerPacks(): StickerPack[] {
  return stickerPacks.filter(p => p.isListed)
}

export function getStickerPackAssetPath(pack: StickerPack, fileName: string): string {
  return `/sticker-packs/${pack.manifest.identifier}/${fileName}`
}
