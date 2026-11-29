import type { StickerPackManifest } from '~~/shared/types/sticker-pack'

const KB = 1024
const WEBP_SIZE = 512
const TRAY_SIZE = 96
const MAX_STATIC_BYTES = 100 * KB
const MAX_ANIMATED_BYTES = 500 * KB
const MAX_TRAY_BYTES = 50 * KB
const MAX_ANIMATED_MS = 10_000
const MIN_FRAME_MS = 8
const IDENTIFIER_PATTERN = /^[A-Za-z0-9_.-]{1,128}$/

type ReadFile = (name: string) => Uint8Array

interface WebPInfo {
  width: number
  height: number
  animated: boolean
  frameDurations: number[]
}

const ascii = (b: Uint8Array, at: number, len: number) => String.fromCharCode(...b.subarray(at, at + len))
const u24 = (b: Uint8Array, at: number) => b[at]! | (b[at + 1]! << 8) | (b[at + 2]! << 16)
const u32 = (b: Uint8Array, at: number) => (u24(b, at) | (b[at + 3]! << 24)) >>> 0

function parseWebP(b: Uint8Array): WebPInfo | undefined {
  if (b.length < 30 || ascii(b, 0, 4) !== 'RIFF' || ascii(b, 8, 4) !== 'WEBP') return undefined
  let width = 0
  let height = 0
  let animated = false
  const frameDurations: number[] = []
  let at = 12
  while (at + 8 <= b.length) {
    const tag = ascii(b, at, 4)
    const size = u32(b, at + 4)
    const body = at + 8
    if (tag === 'VP8X') {
      animated = (b[body]! & 0x02) !== 0
      width = u24(b, body + 4) + 1
      height = u24(b, body + 7) + 1
    }
    else if (tag === 'VP8 ' && !width) {
      width = (b[body + 6]! | (b[body + 7]! << 8)) & 0x3FFF
      height = (b[body + 8]! | (b[body + 9]! << 8)) & 0x3FFF
    }
    else if (tag === 'VP8L' && !width) {
      const bits = u32(b, body + 1)
      width = (bits & 0x3FFF) + 1
      height = ((bits >>> 14) & 0x3FFF) + 1
    }
    else if (tag === 'ANMF') {
      frameDurations.push(u24(b, body + 12))
    }
    at = body + size + (size & 1)
  }
  return { width, height, animated, frameDurations }
}

function isPng96(b: Uint8Array) {
  return (
    b.length >= 24
    && ascii(b, 1, 3) === 'PNG'
    && b[0] === 0x89
    && ascii(b, 12, 4) === 'IHDR'
    && new DataView(b.buffer, b.byteOffset).getUint32(16) === TRAY_SIZE
    && new DataView(b.buffer, b.byteOffset).getUint32(20) === TRAY_SIZE
  )
}

function tryRead(name: string, readFile: ReadFile): Uint8Array | undefined {
  try {
    return readFile(name)
  }
  catch {
    return undefined
  }
}

function validateSticker(name: string, animated: boolean, readFile: ReadFile): string[] {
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

/** Returns a list of WhatsApp sticker pack violations; empty means valid. */
export function validateStickerPack(manifest: StickerPackManifest, readFile: ReadFile): string[] {
  const errors: string[] = []
  const { identifier, name, publisher, animated, stickers } = manifest
  if (!IDENTIFIER_PATTERN.test(identifier) || identifier === '.' || identifier === '..') errors.push('identifier: invalid')
  for (const [key, value] of [['name', name], ['publisher', publisher]] as const) {
    const length = [...value].length
    if (length < 1 || length > 128) errors.push(`${key}: 1-128 chars required`)
  }
  if (stickers.length < 3 || stickers.length > 30) errors.push('stickers: 3-30 required')

  const tray = tryRead(manifest.trayImage, readFile)
  if (!tray || !isPng96(tray)) errors.push(`${manifest.trayImage}: expected ${TRAY_SIZE}x${TRAY_SIZE} PNG`)
  else if (tray.length > MAX_TRAY_BYTES) errors.push(`${manifest.trayImage}: over 50 KB`)

  const maxAccessibility = animated ? 255 : 125
  for (const sticker of stickers) {
    errors.push(...validateSticker(sticker.image, animated, readFile))
    if (sticker.emojis.length < 1 || sticker.emojis.length > 3) errors.push(`${sticker.image}: emojis 1-3 required`)
    if (sticker.accessibilityText && [...sticker.accessibilityText].length > maxAccessibility) {
      errors.push(`${sticker.image}: accessibilityText too long`)
    }
  }
  return errors
}
