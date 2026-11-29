import type { StickerPack, StickerPackManifest } from '../types/sticker-pack'
import testManifest from '../sticker-packs/test.json'

// Pack manifests live in shared/sticker-packs/<id>.json and images in
// public/sticker-packs/<id>/; the manifest route serves the same JSON.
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
