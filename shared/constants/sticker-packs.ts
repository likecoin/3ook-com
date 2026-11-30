import type { StickerPack, StickerPackManifest } from '../types/sticker-pack'
import qAgentManifest from '../sticker-packs/q-agent.json'
import testManifest from '../sticker-packs/test.json'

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
  { manifest: testManifest as StickerPackManifest, isListed: false },
  {
    manifest: qAgentManifest as StickerPackManifest,
    isListed: false,
    libraryPath: '/library?q=Q版特工',
    endsAt: '2026-12-31T23:59:59+08:00',
    signal: {},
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
