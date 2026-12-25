import type { StickerPack, StickerPackManifest } from '../types/sticker-pack'
import fictionSocietyManifest from '../sticker-packs/fiction-society.json'
import fictionSocietyFestivalManifest from '../sticker-packs/fiction-society-festival.json'
import kin1Manifest from '../sticker-packs/kin-1.json'
import kin2Manifest from '../sticker-packs/kin-2.json'
import qAgentManifest from '../sticker-packs/q-agent.json'
import qAgentFestiveManifest from '../sticker-packs/q-agent-festive.json'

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
    signal: {
      packURL: 'https://signal.art/addstickers/#pack_id=40105b328130416cc92f1bc13c117d16&pack_key=09ac2a59d54518182b5047b96ada69d56d5d6ec5fcf3785060873f8419a7e2bc',
    },
  },
  {
    manifest: qAgentFestiveManifest as StickerPackManifest,
    isListed: false,
    libraryPath: '/library?q=Q版特工',
    signal: {
      packURL: 'https://signal.art/addstickers/#pack_id=133b0b87181a7f92a7ba407480cfe0bd&pack_key=eb194343f9d668854d4e6173a9d7fbf6fef21acd48110c7e699280d43e405f2f',
    },
  },
  {
    manifest: kin1Manifest as StickerPackManifest,
    isListed: false,
  },
  {
    manifest: kin2Manifest as StickerPackManifest,
    isListed: false,
  },
  {
    manifest: fictionSocietyManifest as StickerPackManifest,
    isListed: false,
    ogImage: 'og.jpg',
    signal: {
      packURL: 'https://signal.art/addstickers/#pack_id=ccc26cc39808946d776e853639ae09a6&pack_key=7b40bfaad35a15bcce5e12815c4f167a075e3353980b1f29f3fbed96ef788a61',
    },
  },
  {
    manifest: fictionSocietyFestivalManifest as StickerPackManifest,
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
