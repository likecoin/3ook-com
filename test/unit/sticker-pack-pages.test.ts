import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createStickerPack } from '../helpers/create-sticker-pack'
import type { StickerPack } from '~~/shared/types/sticker-pack'
import StickersPage from '~/pages/stickers/index.vue'
import StickerPackPage from '~/pages/stickers/[packId].vue'

const { mockState, mockLogEvent, mockUseHead, mockCreateError } = vi.hoisted(() => ({
  mockState: { packs: [] as StickerPack[], packId: 'demo' },
  mockLogEvent: vi.fn(),
  mockUseHead: vi.fn(),
  mockCreateError: vi.fn(),
}))

vi.mock('~~/shared/constants/sticker-packs', async (importOriginal) => {
  const original = await importOriginal<typeof import('~~/shared/constants/sticker-packs')>()
  return {
    ...original,
    getStickerPack: (id: string) => mockState.packs.find(p => p.manifest.identifier === id),
    getListedStickerPacks: () => mockState.packs.filter(p => p.isListed),
  }
})
mockNuxtImport('useLogEvent', () => mockLogEvent)
mockNuxtImport('useHead', () => mockUseHead)
mockNuxtImport('createError', original => (error: Parameters<typeof original>[0]) => {
  mockCreateError(error)
  return original(error)
})
mockNuxtImport('useRouteParam', () => () => () => mockState.packId)

const LIBRARY_LINK_TAGS = 'll_medium=sticker-library&ll_source=stickers'

function createPack(overrides: Parameters<typeof createStickerPack>[1] = {}) {
  return createStickerPack({
    identifier: 'demo',
    name: '<b>Demo</b> 📚',
    publisher: '<i>3ook.com</i>',
    stickers: [
      { image: '01.webp', emojis: ['📚'], accessibilityText: '<u>One</u>' },
      { image: '02.webp', emojis: ['📖'] },
      { image: '03.webp', emojis: ['🎧', '📚'] },
    ],
  }, overrides)
}

function getHead() {
  return toValue(mockUseHead.mock.calls.at(-1)![0])
}

function getRobots() {
  return getHead().meta.find((meta: { name?: string }) => meta.name === 'robots')?.content
}

beforeEach(() => {
  mockState.packs = []
  mockState.packId = 'demo'
  mockLogEvent.mockClear()
  mockUseHead.mockClear()
  mockCreateError.mockClear()
})

describe('sticker pack page', () => {
  it('previews every sticker lazily and renders manifest strings as text', async () => {
    mockState.packs = [createPack()]
    const wrapper = await mountSuspended(StickerPackPage)

    expect(wrapper.get('h1').text()).toBe('<b>Demo</b> 📚')
    expect(wrapper.text()).toContain('<i>3ook.com</i>')
    expect(wrapper.find('b, i, u').exists()).toBe(false)
    const stickers = wrapper.findAll('img[loading="lazy"]')
    expect(stickers.map(img => [img.attributes('src'), img.attributes('alt')])).toEqual([
      ['/sticker-packs/demo/01.webp', '<u>One</u>'],
      ['/sticker-packs/demo/02.webp', '📖'],
      ['/sticker-packs/demo/03.webp', '🎧📚'],
    ])
    expect(mockLogEvent).toHaveBeenCalledWith('sticker_pack_view', { pack_id: 'demo', platform: 'web' })
  })

  it.each([
    ['/library', `/library?${LIBRARY_LINK_TAGS}`],
    ['/library/chart-202611', `/library/chart-202611?${LIBRARY_LINK_TAGS}`],
    ['/library?x=1#y', `/library?x=1&${LIBRARY_LINK_TAGS}#y`],
    ['/library?q=a%26b', `/library?q=a%26b&${LIBRARY_LINK_TAGS}`],
    ['/store', undefined],
    ['/library/../store', undefined],
    ['/library/%2e%2e/store', undefined],
    ['//evil.com/library', undefined],
    ['/library-of-others', undefined],
    ['https://example.com/library', undefined],
    [undefined, undefined],
  ])('links %s to %s', async (libraryPath, href) => {
    mockState.packs = [createPack({ libraryPath })]
    const wrapper = await mountSuspended(StickerPackPage)
    const link = wrapper.findAll('a').find(a => a.text() === useNuxtApp().$i18n.t('sticker_pack_library_link'))
    expect(link?.attributes('href')).toBe(href)
  })

  it('shows Signal only for packs that plan it', async () => {
    const label = useNuxtApp().$i18n.t('sticker_pack_cta_signal_coming_soon')
    mockState.packs = [createPack({ signal: {} })]
    expect((await mountSuspended(StickerPackPage)).text()).toContain(label)
    mockState.packs = [createPack()]
    expect((await mountSuspended(StickerPackPage)).html()).not.toMatch(/signal/i)
  })

  it.each([
    [true, '/stickers'],
    [false, undefined],
  ])('with isListed %s, links back to %s', async (isListed, href) => {
    mockState.packs = [createPack({ isListed })]
    const wrapper = await mountSuspended(StickerPackPage)
    const label = useNuxtApp().$i18n.t('sticker_pack_back_button')
    expect(wrapper.findAll('a').find(a => a.attributes('aria-label') === label)?.attributes('href')).toBe(href)
  })

  it('is indexable with canonical and OG once listed', async () => {
    mockState.packs = [createPack()]
    await mountSuspended(StickerPackPage)

    expect(getRobots()).toBeUndefined()
    const head = getHead()
    expect(head.link).toContainEqual({ rel: 'canonical', href: 'https://3ook.com/stickers/demo' })
    expect(head.meta).toContainEqual({ property: 'og:url', content: 'https://3ook.com/stickers/demo' })
    expect(head.meta).toContainEqual({ property: 'og:title', content: '<b>Demo</b> 📚' })
  })

  it.each([
    [undefined, 'https://3ook.com/images/og/default.jpg'],
    ['og.jpg', 'https://3ook.com/sticker-packs/demo/og.jpg'],
  ])('with ogImage %s, previews %s', async (ogImage, content) => {
    mockState.packs = [createPack({ ogImage })]
    await mountSuspended(StickerPackPage)
    expect(getHead().meta).toContainEqual({ property: 'og:image', content })
  })

  it('is noindex while unlisted', async () => {
    mockState.packs = [createPack({ isListed: false })]
    await mountSuspended(StickerPackPage)
    expect(getRobots()).toContain('noindex')
  })

  it.each(['nope', 'constructor', '__proto__', 'toString'])('is a fatal 404 for %s', async (packId) => {
    mockState.packId = packId
    await expect(mountSuspended(StickerPackPage)).rejects.toThrow()
    expect(mockCreateError).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 404, fatal: true }))
    expect(mockLogEvent).not.toHaveBeenCalled()
  })
})

describe('sticker pack list page', () => {
  it('lists only listed packs', async () => {
    const hidden = createPack({ isListed: false })
    hidden.manifest.identifier = 'hidden'
    mockState.packs = [createPack(), hidden]
    const wrapper = await mountSuspended(StickersPage)

    expect(wrapper.text()).toContain('<i>3ook.com</i>・3 張貼紙')
    expect(wrapper.findAll('img[src$=".webp"]')).toHaveLength(3)
    expect(wrapper.findAll('a[href^="/stickers/"]').map(a => a.attributes('href'))).toEqual(['/stickers/demo'])
    expect(wrapper.text()).toContain('<b>Demo</b> 📚')
    expect(getRobots()).toBeUndefined()
  })

  it('shows an empty state and stays out of search when nothing is listed', async () => {
    mockState.packs = [createPack({ isListed: false })]
    const wrapper = await mountSuspended(StickersPage)

    expect(wrapper.text()).toContain(useNuxtApp().$i18n.t('stickers_page_empty_title'))
    expect(wrapper.findAll('a[href^="/stickers/"]')).toHaveLength(0)
    expect(getRobots()).toContain('noindex')
  })
})
