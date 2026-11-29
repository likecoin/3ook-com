// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { validateStickerPack } from '../helpers/sticker-pack-validator'
import { getListedStickerPacks, getStickerPack, stickerPacks } from '~~/shared/constants/sticker-packs'

const valid = getStickerPack('test')!.manifest
const readStatic = (name: string) => readFileSync(`public/sticker-packs/test/${name}`)
const animatedFixture = readFileSync('test/fixtures/animated.webp')
const animatedManifest = {
  ...valid,
  animated: true,
  stickers: valid.stickers.map(s => ({ ...s, accessibilityText: undefined })),
}
const readAnimated = (name: string) => (name === 'tray.png' ? readStatic(name) : animatedFixture)

describe('sticker packs', () => {
  it.each(stickerPacks.map(p => [p.manifest.identifier, p] as const))('%s meets WhatsApp limits', (id, pack) => {
    expect(validateStickerPack(pack.manifest, name => readFileSync(`public/sticker-packs/${id}/${name}`))).toEqual([])
  })

  it('test pack stays unlisted', () => {
    expect(getStickerPack('test')?.isListed).toBe(false)
    expect(getListedStickerPacks().some(p => p.manifest.identifier === 'test')).toBe(false)
  })

  it('returns undefined for unknown ids', () => {
    expect(getStickerPack('nope')).toBeUndefined()
  })
})

describe('validateStickerPack', () => {
  it('rejects mixed, oversized and undersized packs', () => {
    expect(validateStickerPack({ ...valid, animated: true }, readStatic)).toContain('01.webp: expected animated')
    expect(validateStickerPack({ ...valid, stickers: valid.stickers.slice(0, 2) }, readStatic)).toContain('stickers: 3-30 required')
    const readPadded = (name: string) => (
      name === '01.webp' ? Buffer.concat([readStatic(name), Buffer.alloc(101 * 1024)]) : readStatic(name)
    )
    expect(validateStickerPack(valid, readPadded)).toEqual(['01.webp: over 100 KB'])
    expect(validateStickerPack({ ...valid, identifier: '..' }, readStatic)).toContain('identifier: invalid')
    expect(validateStickerPack({ ...valid, identifier: '.' }, readStatic)).toContain('identifier: invalid')
    expect(validateStickerPack({ ...valid, identifier: 'a b' }, readStatic)).toContain('identifier: invalid')
  })

  it('checks emoji count, text lengths and accessibility text', () => {
    const [first, ...rest] = valid.stickers as [typeof valid.stickers[number], ...typeof valid.stickers]
    const bad = (s: typeof first) => ({ ...valid, stickers: [s, ...rest] })
    expect(validateStickerPack(bad({ ...first, emojis: [] }), readStatic)).toContain('01.webp: emojis 1-3 required')
    expect(validateStickerPack(bad({ ...first, emojis: ['a', 'b', 'c', 'd'] }), readStatic)).toContain('01.webp: emojis 1-3 required')
    expect(validateStickerPack(bad({ ...first, accessibilityText: 'x'.repeat(126) }), readStatic)).toContain('01.webp: accessibilityText too long')
    expect(validateStickerPack({ ...valid, name: 'x'.repeat(129) }, readStatic)).toContain('name: 1-128 chars required')
    expect(validateStickerPack({ ...valid, publisher: '' }, readStatic)).toContain('publisher: 1-128 chars required')
  })

  it('checks the tray image', () => {
    expect(validateStickerPack(valid, name => (name === 'tray.png' ? new Uint8Array(10) : readStatic(name)))).toContain('tray.png: expected 96x96 PNG')
    expect(validateStickerPack(valid, name => (name === 'tray.png' ? Buffer.concat([readStatic(name), Buffer.alloc(51 * 1024)]) : readStatic(name)))).toContain('tray.png: over 50 KB')
  })

  it('rejects non-WebP and wrong-size stickers', () => {
    expect(validateStickerPack(valid, name => (name === '02.webp' ? new Uint8Array(100) : readStatic(name)))).toContain('02.webp: not a WebP file')

    const narrow = new Uint8Array(readStatic('02.webp'))
    // Low byte of the VP8X canvas width, 512 becomes 257.
    narrow[indexOfAscii(narrow, 'VP8X') + 12] = 0
    expect(validateStickerPack(valid, name => (name === '02.webp' ? narrow : readStatic(name)))).toEqual(['02.webp: expected 512x512'])
  })

  it('accepts an animated pack', () => {
    expect(validateStickerPack(animatedManifest, readAnimated)).toEqual([])
    expect(validateStickerPack(valid, readAnimated)).toContain('01.webp: expected static')
  })

  it('rejects an animated frame under 8 ms', () => {
    const bytes = new Uint8Array(animatedFixture)
    const anmf = indexOfAscii(bytes, 'ANMF')
    // ANMF payload starts 8 bytes after the tag; duration is at payload offset 12.
    bytes[anmf + 8 + 12] = 4
    bytes[anmf + 8 + 13] = 0
    bytes[anmf + 8 + 14] = 0
    expect(validateStickerPack(animatedManifest, name => (name === 'tray.png' ? readStatic(name) : bytes))).toContain('01.webp: frame under 8ms')
  })

  it('rejects an animated sticker over 10 seconds in total', () => {
    const bytes = new Uint8Array(animatedFixture)
    let at = indexOfAscii(bytes, 'ANMF')
    // 6000 ms per frame, two frames, 12 s total.
    while (at !== -1) {
      const d = at + 8 + 12
      bytes[d] = 6000 & 0xFF
      bytes[d + 1] = 6000 >> 8
      at = indexOfAscii(bytes, 'ANMF', at + 1)
    }
    expect(validateStickerPack(animatedManifest, name => (name === 'tray.png' ? readStatic(name) : bytes))).toContain('01.webp: longer than 10s')
  })
})

function indexOfAscii(bytes: Uint8Array, tag: string, from = 0) {
  const codes = [...tag].map(c => c.charCodeAt(0))
  for (let i = from; i <= bytes.length - codes.length; i++) {
    if (codes.every((c, j) => bytes[i + j] === c)) return i
  }
  return -1
}
