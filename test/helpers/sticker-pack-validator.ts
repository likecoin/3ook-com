import { isSignalPackURL, isStickerPackLibraryPath } from '~~/shared/constants/sticker-packs'
import type { StickerPack, StickerPackManifest } from '~~/shared/types/sticker-pack'

// At least as strict as the app's parser (services/whatsapp-stickers-core.ts in 3ook-com-app),
// so that a pack passing CI is never refused on device.

const KB = 1024
const WEBP_SIZE = 512
const TRAY_SIZE = 96
const MAX_STATIC_BYTES = 100 * KB
const MAX_ANIMATED_BYTES = 500 * KB
const MAX_TRAY_BYTES = 50 * KB
const MAX_MANIFEST_BYTES = 64 * KB
const MAX_ANIMATED_MS = 10_000
const MIN_FRAME_MS = 8
const IDENTIFIER_PATTERN = /^[A-Za-z0-9_.-]{1,128}$/
// Plain names only, so that URL resolution in the app gives the file checked here.
const STICKER_FILE_NAME_PATTERN = /^[\w-][\w.-]*\.webp$/
const TRAY_FILE_NAME_PATTERN = /^[\w-][\w.-]*\.png$/
const DATE_WITH_OFFSET_PATTERN = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/
const PNG_SIGNATURE = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]

type ReadFile = (name: string) => Uint8Array

interface ImageSize {
  width: number
  height: number
}

interface WebPInfo extends ImageSize {
  animated: boolean
  frameDurations: number[]
}

const ascii = (b: Uint8Array, at: number, len: number) => String.fromCharCode(...b.subarray(at, at + len))
const u24 = (b: Uint8Array, at: number) => b[at]! | (b[at + 1]! << 8) | (b[at + 2]! << 16)
const u32 = (b: Uint8Array, at: number) => (u24(b, at) | (b[at + 3]! << 24)) >>> 0

interface Chunk {
  tag: string
  at: number
  size: number
}

// Undefined when a chunk runs past the end, i.e. the file is truncated.
function readWebPChunks(b: Uint8Array, start: number, end: number): Chunk[] | undefined {
  const chunks: Chunk[] = []
  let at = start
  while (at < end) {
    if (at + 8 > end) return undefined
    const size = u32(b, at + 4)
    // Odd-sized chunks are padded to an even length.
    const next = at + 8 + size + (size & 1)
    if (next > end) return undefined
    chunks.push({ tag: ascii(b, at, 4), at: at + 8, size })
    at = next
  }
  return chunks
}

const isEncodedImage = ({ tag }: Chunk) => tag === 'VP8 ' || tag === 'VP8L'

// Size of the first encoded image, or undefined when there is none or it holds no data.
function readImageSize(b: Uint8Array, chunks: Chunk[] | undefined): ImageSize | undefined {
  const image = chunks?.find(isEncodedImage)
  if (!image) return undefined
  const { tag, at, size } = image
  if (tag === 'VP8L') {
    if (size <= 5 || b[at] !== 0x2F) return undefined
    const bits = u32(b, at + 1)
    return { width: (bits & 0x3FFF) + 1, height: ((bits >>> 14) & 0x3FFF) + 1 }
  }
  if (size <= 10 || b[at + 3] !== 0x9D || b[at + 4] !== 0x01 || b[at + 5] !== 0x2A) return undefined
  return {
    width: (b[at + 6]! | (b[at + 7]! << 8)) & 0x3FFF,
    height: (b[at + 8]! | (b[at + 9]! << 8)) & 0x3FFF,
  }
}

const readDeclaredSize = (b: Uint8Array, at: number): ImageSize => ({
  width: u24(b, at) + 1,
  height: u24(b, at + 3) + 1,
})

const isSameSize = (a: ImageSize, b: ImageSize) => a.width === b.width && a.height === b.height

// A frame is a 16-byte header, then its own chunks; it may cover only part of the canvas.
function isValidFrame(b: Uint8Array, { at, size }: Chunk, canvas: ImageSize): boolean {
  if (size < 16) return false
  const image = readImageSize(b, readWebPChunks(b, at + 16, at + size))
  const declared = readDeclaredSize(b, at + 6)
  // Offsets are stored halved.
  return (
    !!image
    && isSameSize(image, declared)
    && u24(b, at) * 2 + declared.width <= canvas.width
    && u24(b, at + 3) * 2 + declared.height <= canvas.height
  )
}

function parseWebP(b: Uint8Array): WebPInfo | undefined {
  if (b.length < 20 || ascii(b, 0, 4) !== 'RIFF' || ascii(b, 8, 4) !== 'WEBP') return undefined
  const end = u32(b, 4) + 8
  if (end > b.length) return undefined
  const chunks = readWebPChunks(b, 12, end)
  if (!chunks) return undefined

  // VP8X comes first in an extended file; a simple file starts with its only image.
  const [first, ...rest] = chunks
  if (!first || rest.some(({ tag }) => tag === 'VP8X')) return undefined
  const header = first.tag === 'VP8X' ? first : undefined
  if (header ? header.size < 10 : !isEncodedImage(first)) return undefined
  const canvas = header && readDeclaredSize(b, header.at + 4)

  if (header && canvas && (b[header.at]! & 0x02) !== 0) {
    // An animation keeps every image inside its frames, and declares ANIM before the first one.
    if (rest.some(isEncodedImage)) return undefined
    const firstFrame = rest.findIndex(({ tag }) => tag === 'ANMF')
    if (!rest.some(({ tag, size }, i) => tag === 'ANIM' && size >= 6 && i < firstFrame)) return undefined
    const frames = rest.filter(({ tag }) => tag === 'ANMF')
    if (!frames.every(frame => isValidFrame(b, frame, canvas))) return undefined
    return { ...canvas, animated: true, frameDurations: frames.map(({ at }) => u24(b, at + 12)) }
  }

  const image = readImageSize(b, chunks)
  if (!image || (canvas && !isSameSize(image, canvas))) return undefined
  return { ...image, animated: false, frameDurations: [] }
}

function isPng96(b: Uint8Array) {
  if (b.length < 24 || !PNG_SIGNATURE.every((value, i) => b[i] === value) || ascii(b, 12, 4) !== 'IHDR') return false
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength)
  if (view.getUint32(16) !== TRAY_SIZE || view.getUint32(20) !== TRAY_SIZE) return false
  let hasData = false
  let at = PNG_SIGNATURE.length
  // Each chunk is a length, a type, the data and a CRC; a whole file ends at IEND.
  while (at + 12 <= b.length) {
    const size = view.getUint32(at)
    const next = at + 12 + size
    if (next > b.length) return false
    const tag = ascii(b, at + 4, 4)
    if (tag === 'IDAT' && size > 0) hasData = true
    if (tag === 'IEND') return hasData
    at = next
  }
  return false
}

function isWebURL(value: unknown): boolean {
  if (typeof value !== 'string' || !URL.canParse(value)) return false
  return ['https:', 'http:'].includes(new URL(value).protocol)
}

function isText(value: unknown, min: number, max: number): boolean {
  return typeof value === 'string' && value.length >= min && value.length <= max
}

function tryRead(name: string, readFile: ReadFile): Uint8Array | undefined {
  try {
    return readFile(name)
  }
  catch {
    return undefined
  }
}

function isFileName(value: unknown, pattern: RegExp): boolean {
  return typeof value === 'string' && pattern.test(value)
}

function validateSticker(name: string, animated: boolean, readFile: ReadFile): string[] {
  if (!isFileName(name, STICKER_FILE_NAME_PATTERN)) return [`${name}: invalid file name`]
  const bytes = tryRead(name, readFile)
  if (!bytes) return [`${name}: unreadable`]
  const errors: string[] = []
  const maxBytes = animated ? MAX_ANIMATED_BYTES : MAX_STATIC_BYTES
  if (bytes.length > maxBytes) errors.push(`${name}: over ${maxBytes / KB} KB`)
  const info = parseWebP(bytes)
  if (!info) return [...errors, `${name}: not a WebP file`]
  if (info.width !== WEBP_SIZE || info.height !== WEBP_SIZE) errors.push(`${name}: expected ${WEBP_SIZE}x${WEBP_SIZE}`)
  if (info.animated !== animated) {
    errors.push(`${name}: expected ${animated ? 'animated' : 'static'}`)
  }
  else if (animated) {
    if (info.frameDurations.some(d => d < MIN_FRAME_MS)) errors.push(`${name}: frame under ${MIN_FRAME_MS}ms`)
    if (info.frameDurations.reduce((a, b) => a + b, 0) > MAX_ANIMATED_MS) errors.push(`${name}: longer than 10s`)
  }
  return errors
}

function validateTray(name: string, readFile: ReadFile): string[] {
  if (!isFileName(name, TRAY_FILE_NAME_PATTERN)) return [`${name}: invalid file name`]
  const bytes = tryRead(name, readFile)
  if (!bytes || !isPng96(bytes)) return [`${name}: expected ${TRAY_SIZE}x${TRAY_SIZE} PNG`]
  return bytes.length > MAX_TRAY_BYTES ? [`${name}: over 50 KB`] : []
}

/** Returns a list of WhatsApp sticker pack violations; empty means valid. */
export function validateStickerPack(manifest: StickerPackManifest, readFile: ReadFile): string[] {
  const errors: string[] = []
  const { identifier, animated, stickers } = manifest
  if (new TextEncoder().encode(JSON.stringify(manifest)).length > MAX_MANIFEST_BYTES) errors.push('manifest: over 64 KB')
  if (
    typeof identifier !== 'string'
    || !IDENTIFIER_PATTERN.test(identifier)
    || identifier === '.'
    || identifier === '..'
  ) {
    errors.push('identifier: invalid')
  }
  for (const key of ['name', 'publisher', 'imageDataVersion'] as const) {
    if (!isText(manifest[key], 1, 128)) errors.push(`${key}: 1-128 chars required`)
  }
  if (typeof animated !== 'boolean') errors.push('animated: boolean required')
  for (const key of ['publisherWebsite', 'privacyPolicyWebsite', 'licenseAgreementWebsite'] as const) {
    if (manifest[key] !== undefined && !isWebURL(manifest[key])) errors.push(`${key}: http(s) URL required`)
  }
  if (stickers.length < 3 || stickers.length > 30) errors.push('stickers: 3-30 required')

  errors.push(...validateTray(manifest.trayImage, readFile))

  const maxAccessibility = animated ? 255 : 125
  for (const { image, emojis, accessibilityText } of stickers) {
    errors.push(...validateSticker(image, animated, readFile))
    if (emojis.length < 1 || emojis.length > 3 || !emojis.every(emoji => isText(emoji, 1, Infinity))) errors.push(`${image}: emojis 1-3 required`)
    if (accessibilityText !== undefined && !isText(accessibilityText, 0, maxAccessibility)) {
      errors.push(`${image}: accessibilityText too long`)
    }
  }
  return errors
}

function isDateWithOffset(value: string): boolean {
  const local = DATE_WITH_OFFSET_PATTERN.exec(value)?.[1]
  if (!local) return false
  // Date rolls a missing day over (Feb 30 is Mar 2), so the parts must survive a round trip.
  const date = new Date(`${local}Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 16) === local.slice(0, 16)
}

/** Checks the settings only the website uses. */
export function validateStickerPackEntry(pack: StickerPack): string[] {
  const { manifest: { identifier }, libraryPath, signal } = pack
  const errors: string[] = []
  if (libraryPath !== undefined && !isStickerPackLibraryPath(libraryPath)) {
    errors.push(`${identifier}: invalid libraryPath`)
  }
  if (signal?.packURL !== undefined && !isSignalPackURL(signal.packURL)) {
    errors.push(`${identifier}: invalid signal.packURL`)
  }
  for (const key of ['startsAt', 'endsAt'] as const) {
    const date = pack[key]
    if (date !== undefined && !isDateWithOffset(date)) {
      errors.push(`${identifier}: invalid ${key}`)
    }
  }
  return errors
}

export function validateStickerPackList(packs: StickerPack[]): string[] {
  const ids = packs.map(pack => pack.manifest.identifier)
  const duplicates = new Set(ids.filter((id, i) => ids.indexOf(id) !== i))
  return [...duplicates].map(id => `${id}: duplicate identifier`)
}
