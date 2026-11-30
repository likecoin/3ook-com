// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SIGNAL_PACK_URL, createStickerPack } from '../helpers/create-sticker-pack'
import { validateStickerPack, validateStickerPackEntry, validateStickerPackList } from '../helpers/sticker-pack-validator'
import type { StickerPackManifest } from '~~/shared/types/sticker-pack'
import { getListedStickerPacks, getStickerPack, stickerPacks } from '~~/shared/constants/sticker-packs'

const entry = createStickerPack({
  identifier: 'demo',
  publisherWebsite: 'https://3ook.com',
  stickers: [
    { image: '01.webp', emojis: ['📚'], accessibilityText: 'Number 1' },
    { image: '02.webp', emojis: ['📖'], accessibilityText: 'Number 2' },
    { image: '03.webp', emojis: ['🎧'], accessibilityText: 'Number 3' },
  ],
})
const valid = entry.manifest
const readStatic = (name: string) => readFileSync(`test/fixtures/${name === 'tray.png' ? name : 'static.webp'}`)
const animatedFixture = readFileSync('test/fixtures/animated.webp')
const animatedManifest = {
  ...valid,
  animated: true,
  stickers: valid.stickers.map(s => ({ ...s, accessibilityText: undefined })),
}
const readAnimated = (name: string) => (name === 'tray.png' ? readStatic(name) : animatedFixture)

const withSticker = (bytes: Uint8Array) => (
  validateStickerPack(valid, name => (name === '01.webp' ? bytes : readStatic(name)))
)
const withAnimated = (bytes: Uint8Array) => (
  validateStickerPack(animatedManifest, name => (name === 'tray.png' ? readStatic(name) : bytes))
)
const withTray = (bytes: Uint8Array) => (
  validateStickerPack(valid, name => (name === 'tray.png' ? bytes : readStatic(name)))
)

describe('sticker packs', () => {
  it.each(stickerPacks.map(p => [p.manifest.identifier, p] as const))('%s meets WhatsApp limits', (id, pack) => {
    expect(validateStickerPack(pack.manifest, name => readFileSync(`public/sticker-packs/${id}/${name}`))).toEqual([])
  })

  it.each(stickerPacks.map(p => [p.manifest.identifier, p] as const))('%s has valid site settings', (_, pack) => {
    expect(validateStickerPackEntry(pack)).toEqual([])
  })

  it('has unique identifiers', () => {
    expect(validateStickerPackList(stickerPacks)).toEqual([])
  })

  it.each(['nope', 'test'])('returns undefined for unknown id %s', (id) => {
    expect(getStickerPack(id)).toBeUndefined()
  })

  it('q-agent pack stays unlisted with its campaign settings', () => {
    const pack = getStickerPack('q-agent')!
    expect(pack).toMatchObject({
      isListed: false,
      libraryPath: '/library?q=Q版特工',
      endsAt: '2026-12-31T23:59:59+08:00',
      signal: {},
      manifest: { name: 'Q版特工', publisher: '突破出版社', animated: true },
    })
    expect(pack.manifest.stickers).toHaveLength(18)
    expect(pack.manifest.stickers[0]).toEqual({ image: '01.webp', emojis: ['😔'], accessibilityText: '冇心機' })
    expect(pack.manifest.stickers.at(-1)).toEqual({ image: '18.webp', emojis: ['👍'], accessibilityText: '讚' })
    expect(getListedStickerPacks()).not.toContain(pack)
  })
})

describe('validateStickerPack', () => {
  it('accepts a static pack', () => {
    expect(validateStickerPack(valid, readStatic)).toEqual([])
  })

  it('rejects mixed, oversized and undersized packs', () => {
    expect(validateStickerPack({ ...valid, animated: true }, readStatic)).toContain('01.webp: expected animated')
    expect(validateStickerPack({ ...valid, stickers: valid.stickers.slice(0, 2) }, readStatic)).toContain('stickers: 3-30 required')
    expect(withSticker(Buffer.concat([readStatic('01.webp'), Buffer.alloc(101 * 1024)]))).toEqual(['01.webp: over 100 KB'])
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
    expect(withTray(new Uint8Array(10))).toContain('tray.png: expected 96x96 PNG')
    expect(withTray(Buffer.concat([readStatic('tray.png'), Buffer.alloc(51 * 1024)]))).toContain('tray.png: over 50 KB')
  })

  it('rejects non-WebP and wrong-size stickers', () => {
    expect(validateStickerPack(valid, name => (name === '02.webp' ? new Uint8Array(100) : readStatic(name)))).toContain('02.webp: not a WebP file')

    const narrow = Buffer.from(readStatic('02.webp'))
    setCanvasSize(narrow, 256, 512)
    setEncodedSize(narrow, 256, 512)
    expect(validateStickerPack(valid, name => (name === '02.webp' ? narrow : readStatic(name)))).toEqual(['02.webp: expected 512x512'])
  })

  it('accepts an animated pack', () => {
    expect(withAnimated(animatedFixture)).toEqual([])
    expect(validateStickerPack(valid, readAnimated)).toContain('01.webp: expected static')
  })

  it('rejects an animated frame under 8 ms', () => {
    const bytes = new Uint8Array(animatedFixture)
    const anmf = indexOfAscii(bytes, 'ANMF')
    // ANMF payload starts 8 bytes after the tag; duration is at payload offset 12.
    bytes[anmf + 8 + 12] = 4
    bytes[anmf + 8 + 13] = 0
    bytes[anmf + 8 + 14] = 0
    expect(withAnimated(bytes)).toContain('01.webp: frame under 8ms')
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
    expect(withAnimated(bytes)).toContain('01.webp: longer than 10s')
  })
})

describe('validateStickerPack against app parser', () => {
  const withManifest = (overrides: Record<string, unknown>) => (
    validateStickerPack({ ...valid, ...overrides } as StickerPackManifest, readStatic)
  )
  const withFirstSticker = (overrides: Record<string, unknown>) => (
    withManifest({ stickers: [{ ...valid.stickers[0]!, ...overrides }, ...valid.stickers.slice(1)] })
  )

  it.each([undefined, '', 1, 'x'.repeat(129)])('rejects image data version %o', (imageDataVersion) => {
    expect(withManifest({ imageDataVersion })).toEqual(['imageDataVersion: 1-128 chars required'])
  })

  it.each(['publisherWebsite', 'privacyPolicyWebsite', 'licenseAgreementWebsite'])('checks %s', (key) => {
    for (const value of ['', null, 1, '3ook.com', 'javascript:alert(1)', 'ftp://3ook.com']) {
      expect(withManifest({ [key]: value })).toEqual([`${key}: http(s) URL required`])
    }
    for (const value of [undefined, 'https://3ook.com', 'http://3ook.com']) {
      expect(withManifest({ [key]: value })).toEqual([])
    }
  })

  // Each would resolve to another URL in the app than the file read here.
  it.each([
    undefined,
    '',
    '.webp',
    '../demo/01.webp',
    'sub/01.webp',
    '/01.webp',
    'https://3ook.com/01.webp',
    'sub\\01.webp',
    '01.webp?v=2',
    '01.webp#a',
    '%30.webp',
    '0 1.webp',
    '01.webp ',
    '01.png',
    '01',
  ])('rejects sticker file name %o', (image) => {
    const stickers = [{ ...valid.stickers[0]!, image }, ...valid.stickers.slice(1)]
    const errors = validateStickerPack({ ...valid, stickers } as StickerPackManifest, name => (
      name === 'tray.png' ? readStatic(name) : readStatic('01.webp')
    ))
    expect(errors).toEqual([`${image}: invalid file name`])
  })

  it.each([
    undefined,
    '',
    '.png',
    '../demo/tray.png',
    'tray.png?v=2',
    'tray.png#a',
    '%74ray.png',
    'tray.webp',
  ])('rejects tray file name %o', (trayImage) => {
    const errors = validateStickerPack({ ...valid, trayImage } as StickerPackManifest, name => (
      valid.stickers.some(({ image }) => image === name) ? readStatic(name) : readStatic('tray.png')
    ))
    expect(errors).toEqual([`${trayImage}: invalid file name`])
  })

  it('rejects missing identifier', () => {
    expect(withManifest({ identifier: undefined })).toEqual(['identifier: invalid'])
  })

  it('rejects an animated field that is not a boolean', () => {
    expect(withManifest({ animated: undefined })).toContain('animated: boolean required')
  })

  it('rejects a manifest the app would not download', () => {
    expect(withManifest({ extra: 'x'.repeat(64 * 1024) })).toEqual(['manifest: over 64 KB'])
  })

  it('rejects empty emoji and non-string accessibility text', () => {
    expect(withFirstSticker({ emojis: ['📚', ''] })).toEqual(['01.webp: emojis 1-3 required'])
    expect(withFirstSticker({ emojis: [1] })).toEqual(['01.webp: emojis 1-3 required'])
    expect(withFirstSticker({ accessibilityText: null })).toEqual(['01.webp: accessibilityText too long'])
  })

  it('counts lengths in UTF-16 code units', () => {
    expect(withManifest({ name: '📚'.repeat(64) })).toEqual([])
    expect(withManifest({ name: '📚'.repeat(65) })).toEqual(['name: 1-128 chars required'])
    expect(withManifest({ publisher: '📚'.repeat(65) })).toEqual(['publisher: 1-128 chars required'])
    expect(withFirstSticker({ accessibilityText: '📚'.repeat(63) })).toEqual(['01.webp: accessibilityText too long'])
  })

  it('rejects truncated WebP', () => {
    const bytes = readStatic('01.webp')
    expect(withSticker(bytes.subarray(0, bytes.length - 2))).toEqual(['01.webp: not a WebP file'])

    // The RIFF size is corrected, so only the last chunk runs past it.
    const cut = setRIFFSize(Buffer.from(bytes.subarray(0, bytes.length - 2)))
    expect(withSticker(cut)).toEqual(['01.webp: not a WebP file'])

    const withPartialHeader = setRIFFSize(Buffer.concat([bytes, Buffer.from('EXIF')]))
    expect(withSticker(withPartialHeader)).toEqual(['01.webp: not a WebP file'])

    const unpadded = Buffer.concat([Buffer.from('EXIF'), Buffer.from([1, 0, 0, 0]), Buffer.alloc(1)])
    expect(withSticker(setRIFFSize(Buffer.concat([bytes, unpadded])))).toEqual(['01.webp: not a WebP file'])
    expect(withSticker(setRIFFSize(Buffer.concat([bytes, unpadded, Buffer.alloc(1)])))).toEqual([])
  })

  it('rejects static WebP without image data', () => {
    const vp8x = getTopLevelChunk(readStatic('01.webp'), 'VP8X')
    expect(withSticker(buildWebP(vp8x))).toEqual(['01.webp: not a WebP file'])
    expect(withSticker(buildWebP(vp8x, buildChunk('VP8 ', Buffer.alloc(0))))).toEqual(['01.webp: not a WebP file'])
    expect(withSticker(buildWebP(vp8x, buildChunk('VP8L', Buffer.alloc(0))))).toEqual(['01.webp: not a WebP file'])
    expect(withSticker(buildWebP(vp8x, buildChunk('VP8 ', Buffer.alloc(20))))).toEqual(['01.webp: not a WebP file'])
  })

  it('rejects an animated flag without frames', () => {
    const vp8x = getTopLevelChunk(animatedFixture, 'VP8X')
    const anim = getTopLevelChunk(animatedFixture, 'ANIM')
    expect(withAnimated(buildWebP(vp8x, anim))).toContain('01.webp: not a WebP file')
  })

  it('rejects frames without image data', () => {
    const vp8x = getTopLevelChunk(animatedFixture, 'VP8X')
    const anim = getTopLevelChunk(animatedFixture, 'ANIM')
    const frame = getTopLevelChunk(animatedFixture, 'ANMF')
    const frameHeader = frame.subarray(8, 24)
    const alpha = buildChunk('ALPH', Buffer.alloc(4))
    const emptyVP8 = buildChunk('VP8 ', Buffer.alloc(0))
    expect(withAnimated(buildWebP(vp8x, anim, frame))).toEqual([])
    for (const body of [[], [alpha], [emptyVP8], [Buffer.from('VP8 ')]]) {
      const emptyFrame = buildChunk('ANMF', Buffer.concat([frameHeader, ...body]))
      expect(withAnimated(buildWebP(vp8x, anim, frame, emptyFrame))).toContain('01.webp: not a WebP file')
    }
    const overrun = Buffer.from(frame)
    overrun.writeUInt32LE(overrun.length, indexOfAscii(overrun, 'VP8 ') + 4)
    expect(withAnimated(buildWebP(vp8x, anim, overrun))).toContain('01.webp: not a WebP file')
  })

  it('requires VP8X first and once', () => {
    const vp8x = getTopLevelChunk(readStatic('01.webp'), 'VP8X')
    const vp8 = getTopLevelChunk(readStatic('01.webp'), 'VP8 ')
    expect(withSticker(buildWebP(vp8x, vp8))).toEqual([])
    expect(withSticker(buildWebP(vp8, vp8x))).toEqual(['01.webp: not a WebP file'])
    expect(withSticker(buildWebP(vp8x, vp8x, vp8))).toEqual(['01.webp: not a WebP file'])
    expect(withSticker(buildWebP(vp8x, vp8, vp8x))).toEqual(['01.webp: not a WebP file'])
  })

  it('requires an image first without VP8X', () => {
    const vp8 = getTopLevelChunk(readStatic('01.webp'), 'VP8 ')
    const alpha = buildChunk('ALPH', Buffer.alloc(4))
    expect(withSticker(buildWebP(vp8))).toEqual([])
    expect(withSticker(buildWebP(alpha, vp8))).toEqual(['01.webp: not a WebP file'])
    expect(withSticker(buildWebP(Buffer.alloc(0)))).toEqual(['01.webp: not a WebP file'])
  })

  it('rejects an image outside frames of animation', () => {
    const vp8x = getTopLevelChunk(animatedFixture, 'VP8X')
    const anim = getTopLevelChunk(animatedFixture, 'ANIM')
    const frame = getTopLevelChunk(animatedFixture, 'ANMF')
    const vp8 = getTopLevelChunk(readStatic('01.webp'), 'VP8 ')
    const vp8l = buildChunk('VP8L', Buffer.from([0x2F, 0, 0, 0, 0, 0]))
    for (const image of [vp8, vp8l]) {
      expect(withAnimated(buildWebP(vp8x, anim, frame, image))).toContain('01.webp: not a WebP file')
      expect(withAnimated(buildWebP(vp8x, image, anim, frame))).toContain('01.webp: not a WebP file')
    }
  })

  it('requires a whole ANIM chunk before the first frame', () => {
    const vp8x = getTopLevelChunk(animatedFixture, 'VP8X')
    const anim = getTopLevelChunk(animatedFixture, 'ANIM')
    const frame = getTopLevelChunk(animatedFixture, 'ANMF')
    const shortAnim = buildChunk('ANIM', Buffer.alloc(5))
    expect(withAnimated(buildWebP(vp8x, frame))).toContain('01.webp: not a WebP file')
    expect(withAnimated(buildWebP(vp8x, frame, anim, frame))).toContain('01.webp: not a WebP file')
    expect(withAnimated(buildWebP(vp8x, shortAnim, frame))).toContain('01.webp: not a WebP file')
  })

  it('rejects static WebP with a canvas other than its image', () => {
    for (const [width, height] of [[256, 512], [512, 256]] as const) {
      const bytes = Buffer.from(readStatic('01.webp'))
      setEncodedSize(bytes, width, height)
      expect(withSticker(bytes)).toEqual(['01.webp: not a WebP file'])
    }
  })

  it.each([
    ['width', 6],
    ['height', 9],
  ])('rejects frames whose declared %s differs from the image', (_, offset) => {
    const bytes = Buffer.from(animatedFixture)
    bytes.writeUIntLE(255, indexOfAscii(bytes, 'ANMF') + 8 + offset, 3)
    expect(withAnimated(bytes)).toContain('01.webp: not a WebP file')
  })

  it.each([
    ['x', 0],
    ['y', 3],
  ])('requires frames to fit the canvas in %s', (_, offset) => {
    const bytes = Buffer.from(animatedFixture)
    const frame = indexOfAscii(bytes, 'ANMF') + 8
    bytes.writeUIntLE(255, frame + 6, 3)
    bytes.writeUIntLE(255, frame + 9, 3)
    setEncodedSize(bytes, 256, 256)
    // Offsets are stored halved, so 128 puts a 256 px frame at the far edge.
    bytes.writeUIntLE(128, frame + offset, 3)
    expect(withAnimated(bytes)).toEqual([])
    bytes.writeUIntLE(129, frame + offset, 3)
    expect(withAnimated(bytes)).toContain('01.webp: not a WebP file')
  })

  it('rejects PNG without IEND or image data', () => {
    const tray = readStatic('tray.png')
    const error = ['tray.png: expected 96x96 PNG']
    expect(withTray(tray.subarray(0, tray.length - 12))).toEqual(error)
    expect(withTray(tray.subarray(0, tray.length - 1))).toEqual(error)

    const idat = indexOfAscii(tray, 'IDAT') - 4
    const beforeIDAT = tray.subarray(0, idat)
    const iend = tray.subarray(tray.length - 12)
    expect(withTray(Buffer.concat([beforeIDAT, iend]))).toEqual(error)
    const emptyIDAT = Buffer.concat([Buffer.alloc(4), Buffer.from('IDAT'), Buffer.alloc(4)])
    expect(withTray(Buffer.concat([beforeIDAT, emptyIDAT, iend]))).toEqual(error)

    const badSignature = Buffer.from(tray)
    badSignature[4] = 0
    expect(withTray(badSignature)).toEqual(error)
  })
})

describe('validateStickerPackEntry', () => {
  it.each([
    '/library',
    '/library/chart-202611',
    '/library?x=1#y',
    '/library#y',
    '/library?x=a%2Fb%5Cc#d%2fe%5cf',
    '/library/閱讀',
    '/library/a/../b',
    undefined,
  ])('accepts library path %s', (libraryPath) => {
    expect(validateStickerPackEntry({ ...entry, libraryPath })).toEqual([])
  })

  it.each([
    '',
    '/store',
    '/libraryx',
    'library',
    'https://3ook.com/library',
    '//evil.com/library',
    '//3ook.com/library',
    '//path.invalid/library',
    '/library/..%2Fstore',
    '/library/..%2fstore',
    '/library/..%5Cstore',
    '/library/..%5cstore',
    '//',
    '/\\evil.com/library',
    '/library/../store',
    '/library/..',
    '/library/%2e%2e/store',
    '/library/.%2E/store',
    '/library/../library-of-others',
    '/library\\..\\store',
    '/library\\chart',
  ])('rejects library path %s', (libraryPath) => {
    expect(validateStickerPackEntry({ ...entry, libraryPath })).toEqual(['demo: invalid libraryPath'])
  })

  it.each([
    undefined,
    {},
    { packURL: SIGNAL_PACK_URL },
    { packURL: SIGNAL_PACK_URL.replace(/a{32}/, 'A'.repeat(32)) },
  ])('accepts Signal settings %j', (signal) => {
    expect(validateStickerPackEntry({ ...entry, signal })).toEqual([])
  })

  it.each([
    '',
    'https://signal.art/addstickers/',
    SIGNAL_PACK_URL.replace('https:', 'http:'),
    SIGNAL_PACK_URL.replace('signal.art', 'evil.com'),
    SIGNAL_PACK_URL.replace('signal.art', 'signal.art.evil.com'),
    SIGNAL_PACK_URL.replace('signal.art', 'signal.art@evil.com'),
    SIGNAL_PACK_URL.replace('signal.art/', 'signalxart/'),
    SIGNAL_PACK_URL.replace('#', '?'),
    SIGNAL_PACK_URL.replace('pack_id=a', 'pack_id='),
    SIGNAL_PACK_URL.replace('pack_id=a', 'pack_id=g'),
    SIGNAL_PACK_URL.replace(/b$/, ''),
    `${SIGNAL_PACK_URL}b`,
    `${SIGNAL_PACK_URL}&x=1`,
    `${SIGNAL_PACK_URL}\n`,
    ` ${SIGNAL_PACK_URL}`,
    `javascript:alert(1)//${SIGNAL_PACK_URL}`,
  ])('rejects Signal pack URL %j', (packURL) => {
    expect(validateStickerPackEntry({ ...entry, signal: { packURL } })).toEqual(['demo: invalid signal.packURL'])
  })

  it.each(['startsAt', 'endsAt'])('requires a real date with offset for %s', (key) => {
    const validDates = [
      '2026-12-31T23:59:59+08:00',
      '2026-12-31T15:59:59Z',
      '2026-12-31T15:59:59.000Z',
      '2026-12-31T15:59-03:30',
      '2028-02-29T00:00:00+08:00',
      undefined,
    ]
    for (const value of validDates) {
      expect(validateStickerPackEntry({ ...entry, [key]: value }), value).toEqual([])
    }
    const invalidDates = ['', '2026-12-31', '2026-12-31T23:59:59', '2026-13-01T00:00:00+08:00', 'soon']
    for (const value of invalidDates) {
      expect(validateStickerPackEntry({ ...entry, [key]: value }), value).toEqual([`demo: invalid ${key}`])
    }
  })

  it.each(['startsAt', 'endsAt'])('rejects dates that do not exist for %s', (key) => {
    const dates = [
      '2026-02-30T00:00:00+08:00',
      '2026-04-31T00:00:00+08:00',
      '2027-02-29T00:00:00+08:00',
      '2026-00-10T00:00:00+08:00',
      '2026-01-00T00:00:00+08:00',
      '2026-12-31T24:00:00+08:00',
      '2026-12-31T25:00:00+08:00',
      '2026-12-31T23:60:00+08:00',
      '2026-12-31T23:59:60+08:00',
      '2026-12-31T23:59:59+24:00',
      '2026-12-31T23:59:59+15:00',
      '2026-12-31T23:59:59+08:60',
      '2026-12-31T23:59:59+0800',
    ]
    for (const value of dates) {
      expect(validateStickerPackEntry({ ...entry, [key]: value }), value).toEqual([`demo: invalid ${key}`])
    }
  })

  it('rejects duplicate identifiers', () => {
    expect(validateStickerPackList([entry, entry])).toEqual(['demo: duplicate identifier'])
  })
})

function buildChunk(tag: string, data: Uint8Array) {
  const size = Buffer.alloc(4)
  size.writeUInt32LE(data.length)
  return Buffer.concat([Buffer.from(tag), size, data, Buffer.alloc(data.length & 1)])
}

function buildWebP(...chunks: Uint8Array[]) {
  return setRIFFSize(Buffer.concat([Buffer.from('RIFF....WEBP'), ...chunks]))
}

function setRIFFSize(bytes: Buffer) {
  bytes.writeUInt32LE(bytes.length - 8, 4)
  return bytes
}

function setCanvasSize(bytes: Buffer, width: number, height: number) {
  const canvas = indexOfAscii(bytes, 'VP8X') + 8 + 4
  bytes.writeUIntLE(width - 1, canvas, 3)
  bytes.writeUIntLE(height - 1, canvas + 3, 3)
}

function setEncodedSize(bytes: Buffer, width: number, height: number) {
  const size = indexOfAscii(bytes, 'VP8 ') + 8 + 6
  bytes.writeUInt16LE(width, size)
  bytes.writeUInt16LE(height, size + 2)
}

function getTopLevelChunk(bytes: Buffer, tag: string) {
  const at = indexOfAscii(bytes, tag)
  const size = bytes.readUInt32LE(at + 4)
  return Buffer.from(bytes.subarray(at, at + 8 + size + (size & 1)))
}

function indexOfAscii(bytes: Uint8Array, tag: string, from = 0) {
  const codes = [...tag].map(c => c.charCodeAt(0))
  for (let i = from; i <= bytes.length - codes.length; i++) {
    if (codes.every((c, j) => bytes[i + j] === c)) return i
  }
  return -1
}
