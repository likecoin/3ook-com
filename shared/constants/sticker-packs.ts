import type { StickerPack, StickerPackManifest } from '../types/sticker-pack'
import mengshu1Manifest from '../sticker-packs/mengshu-1.json'
import mengshu2Manifest from '../sticker-packs/mengshu-2.json'
import qAgentManifest from '../sticker-packs/q-agent.json'

const LIBRARY_PATH_BASE = 'https://path.invalid'

// The app sends store links to an external browser, so packs link only to the library.
// Checked after URL normalisation, which resolves plain and encoded dot segments.
export function isStickerPackLibraryPath(path: string): boolean {
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return false
  try {
    const { origin, pathname } = new URL(path, LIBRARY_PATH_BASE)
    return (
      origin === LIBRARY_PATH_BASE
      && (pathname === '/library' || pathname.startsWith('/library/'))
      // Normalisation leaves encoded separators alone, but a later decode would not.
      && !/%2f|%5c/i.test(pathname)
    )
  }
  catch {
    return false
  }
}

export function isSignalPackURL(url: string): boolean {
  return /^https:\/\/signal\.art\/addstickers\/#pack_id=[\da-fA-F]{32}&pack_key=[\da-fA-F]{64}$/.test(url)
}

// no-transform keeps Cloudflare Polish from re-encoding images,
// which WhatsApp would then refuse.
export const STICKER_PACK_CACHE_CONTROL = 'public, max-age=300, no-transform'

// Manifests live in shared/sticker-packs/<id>.json, images in public/sticker-packs/<id>/;
// the manifest route serves the same JSON.
export const stickerPacks: StickerPack[] = [
  {
    manifest: qAgentManifest as StickerPackManifest,
    isListed: false,
    libraryPath: '/library?q=Q版特工',
    signal: {},
  },
  {
    manifest: mengshu1Manifest as StickerPackManifest,
    isListed: false,
  },
  {
    manifest: mengshu2Manifest as StickerPackManifest,
    isListed: false,
  },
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
