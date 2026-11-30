import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createStickerPack } from '../helpers/create-sticker-pack'
import { getStickerPack, stickerPacks } from '~~/shared/constants/sticker-packs'
import { getStickerPackTheme } from '~~/shared/constants/sticker-pack-themes'
import StickerPackPage from '~/pages/stickers/[packId].vue'
import StickerPackThemedPage from '~/components/StickerPackThemedPage.vue'

const { mockState, mockUseHead, mockUseWhatsAppStickers } = vi.hoisted(() => ({
  mockState: { packId: 'q-agent' },
  mockUseHead: vi.fn(),
  mockUseWhatsAppStickers: { addPack: vi.fn() },
}))

mockNuxtImport('useLogEvent', () => vi.fn())
mockNuxtImport('useHead', () => mockUseHead)
mockNuxtImport('useRouteParam', () => () => () => mockState.packId)
mockNuxtImport('useWhatsAppStickers', () => () => ({
  isSupported: ref(true),
  isPending: ref(false),
  addPack: mockUseWhatsAppStickers.addPack,
}))

const originalPacks = [...stickerPacks]
const theme = getStickerPackTheme('q-agent')!
const BEFORE_END = new Date('2026-12-31T23:59:59.999+08:00')
const AT_END = new Date('2027-01-01T00:00:00+08:00')

const wrappers: { unmount: () => void }[] = []

async function mountPage(component: Parameters<typeof mountSuspended>[0] = StickerPackPage, options = {}) {
  const wrapper = await mountSuspended(component, options)
  wrappers.push(wrapper)
  await nextTick()
  return wrapper
}

function getHrefs(wrapper: Awaited<ReturnType<typeof mountPage>>) {
  return wrapper.findAll('a').map(a => a.attributes('href') ?? '')
}

function getLinkTags(llMedium: string) {
  return `ll_medium=${llMedium}&ll_source=stickers`
}

function $t(key: string, params: Record<string, unknown> = {}) {
  return useNuxtApp().$i18n.t(key, params)
}

function setVisibility(state: DocumentVisibilityState) {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state)
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  mockState.packId = 'q-agent'
  mockUseHead.mockClear()
  mockUseWhatsAppStickers.addPack.mockClear()
  clearNuxtState('sticker-pack-now')
  vi.useFakeTimers({ toFake: ['Date'], now: BEFORE_END })
})

afterEach(() => {
  stickerPacks.splice(0, stickerPacks.length, ...originalPacks)
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('themed sticker pack page', () => {
  it('keeps the plain layout for other packs', async () => {
    stickerPacks.push(createStickerPack({ identifier: 'demo', name: 'Demo' }))
    mockState.packId = 'demo'
    const wrapper = await mountPage()
    expect(wrapper.find('[role="tablist"]').exists()).toBe(false)
    expect(wrapper.get('h1').text()).toBe('Demo')
    expect(wrapper.html()).not.toMatch(/signal/i)
  })

  it('renders all three tabs with stickers first', async () => {
    const wrapper = await mountPage()
    expect(wrapper.findAll('[role="tab"]').map(tab => tab.text())).toEqual([
      $t('sticker_pack_theme_tab_stickers'),
      $t('sticker_pack_theme_tab_intro'),
      $t('sticker_pack_theme_tab_books'),
    ])
    const panels = wrapper.findAll('[role="tabpanel"]')
    expect(panels.map(panel => panel.attributes('hidden') === undefined)).toEqual([true, false, false])
    expect(panels[0]!.text()).toContain('冇心機')
    expect(panels[1]!.text()).toContain('「比張達明英俊，較黎明遜色少許。」')
    expect(panels[2]!.text()).toContain('街頭魔術師與消失的孩子')
  })

  it('puts the add button before the stickers', async () => {
    const wrapper = await mountPage()
    const panel = wrapper.findAll('[role="tabpanel"]')[0]!
    const html = panel.html()
    const ctaAt = html.indexOf($t('sticker_pack_desktop_hint'))
    const signalAt = html.indexOf($t('sticker_pack_cta_signal_coming_soon'))
    expect(ctaAt).toBeGreaterThan(-1)
    expect(signalAt).toBeGreaterThan(ctaAt)
    expect(signalAt).toBeLessThan(html.indexOf('/sticker-packs/q-agent/01.webp'))
    expect(panel.findAll('img[src^="/sticker-packs/q-agent/"]').map(img => [
      img.attributes('src'), img.attributes('alt'), img.attributes('loading'),
    ])).toEqual(getStickerPack('q-agent')!.manifest.stickers.map(sticker => [
      `/sticker-packs/q-agent/${sticker.image}`, sticker.accessibilityText, 'lazy',
    ]))
  })

  it('never hands over the pack by itself', async () => {
    await mountPage()
    expect(mockUseWhatsAppStickers.addPack).not.toHaveBeenCalled()
  })

  it('invites Library members until the books leave', async () => {
    const wrapper = await mountPage()
    expect(wrapper.get('h1').text()).toContain('限時暢讀')
    expect(wrapper.text()).toContain($t('sticker_pack_theme_deadline', { month: 1, day: 1 }))
    const cta = wrapper.findAll('a').find(a => a.text() === $t('sticker_pack_theme_cta_member'))
    expect(cta?.attributes('href')).toBe(`/member?${getLinkTags('sticker-hero')}`)
    expect(wrapper.text()).not.toContain($t('sticker_pack_theme_cta_read', { name: 'Q版特工' }))
  })

  it('links to the series once the books leave', async () => {
    vi.setSystemTime(AT_END)
    const wrapper = await mountPage()
    expect(wrapper.text()).not.toContain('限時')
    expect(wrapper.text()).not.toContain('下架')
    expect(getHrefs(wrapper).some(href => href.startsWith('/member'))).toBe(false)
    const cta = wrapper.findAll('a').find(a => a.text() === $t('sticker_pack_theme_cta_read', { name: 'Q版特工' }))
    expect(decodeURI(cta!.attributes('href')!)).toBe(`/library?q=Q版特工&${getLinkTags('sticker-hero')}`)
  })

  it('starts from the server time and catches up after mount', async () => {
    useState('sticker-pack-now', () => BEFORE_END)
    vi.setSystemTime(AT_END)
    const wrapper = await mountSuspended(StickerPackPage)
    wrappers.push(wrapper)
    await nextTick()
    expect(wrapper.text()).not.toContain('限時')
  })

  it('switches while the page stays open', async () => {
    const wrapper = await mountPage()
    setVisibility('hidden')
    vi.setSystemTime(AT_END)
    setVisibility('visible')
    await nextTick()
    expect(wrapper.text()).not.toContain('限時')
  })

  it('keeps every link in the library or membership page', async () => {
    const wrapper = await mountPage()
    const hrefs = getHrefs(wrapper)
    const books = theme.bookGroups.flatMap(group => group.books)
    expect(wrapper.findAll('[role="tabpanel"]')[2]!.findAll('a').map(a => a.attributes('href')))
      .toEqual(books.map(book => `/library/${book.classId}?${getLinkTags('sticker-books')}`))
    expect(hrefs.filter(href => /^\/library\/0x[\da-f]{40}\?ll_medium=sticker-(?:intro|books)&ll_source=stickers$/.test(href))).toHaveLength(37)
    expect(wrapper.findAll('[role="tabpanel"]')[1]!.findAll('a').map(a => a.attributes('href')))
      .toEqual([`/library/${theme.intro.ending.classId}?${getLinkTags('sticker-intro')}`])
    expect(hrefs).toHaveLength(38)
    for (const href of hrefs) {
      expect(href).not.toMatch(/utm_|\/store/i)
    }
  })

  it('keeps the locale prefix and link tags in English', async () => {
    const { $i18n } = useNuxtApp()
    const originalLocale = $i18n.locale.value
    await $i18n.setLocale('en')
    try {
      const hrefs = getHrefs(await mountPage())
      expect(hrefs).toContain(`/en/member?${getLinkTags('sticker-hero')}`)
      expect(hrefs).toContain(`/en/library/${theme.intro.ending.classId}?${getLinkTags('sticker-intro')}`)
      expect(hrefs.filter(href => /^\/en\/library\/0x[\da-f]{40}\?ll_medium=sticker-books&ll_source=stickers$/.test(href))).toHaveLength(36)

      vi.setSystemTime(AT_END)
      clearNuxtState('sticker-pack-now')
      expect(getHrefs(await mountPage()).map(decodeURI)).toContain(`/en/library?q=Q版特工&${getLinkTags('sticker-hero')}`)
    }
    finally {
      await $i18n.setLocale(originalLocale)
    }
  })

  it('sizes every image and lazy loads covers', async () => {
    const wrapper = await mountPage()
    for (const img of wrapper.findAll('img')) {
      expect(Number(img.attributes('width')), img.attributes('src')).toBeGreaterThan(0)
      expect(Number(img.attributes('height')), img.attributes('src')).toBeGreaterThan(0)
    }
    const covers = wrapper.findAll('img[src*="/covers/"]')
    expect(covers).toHaveLength(36)
    expect(covers.every(img => img.attributes('loading') === 'lazy')).toBe(true)
  })

  it('gives omnibus titles wider columns on phones', async () => {
    const wrapper = await mountPage()
    const grids = wrapper.findAll('[role="tabpanel"]')[2]!.findAll('ul')
    expect(grids.map(grid => grid.classes('grid-cols-2'))).toEqual([true, false])
    expect(grids.map(grid => grid.classes('grid-cols-3'))).toEqual([false, true])
  })

  it('marks book content as Hong Kong Chinese', async () => {
    const wrapper = await mountPage()
    for (const text of ['全套 44 集', '阿Wing 是誰？', '鴉殺', '冇心機']) {
      const element = wrapper.findAll('[lang="zh-Hant-HK"]').find(e => e.text().includes(text))
      expect(element, text).toBeDefined()
    }
  })

  it('is noindex while unlisted', async () => {
    await mountPage()
    const head = toValue(mockUseHead.mock.calls.at(-1)![0])
    expect(head.meta).toContainEqual({ name: 'robots', content: 'noindex, nofollow' })
  })

  it('drops the old campaign copy', async () => {
    const wrapper = await mountPage()
    expect(wrapper.text()).not.toMatch(/入館|頻道|截止/)
  })

  it('renders theme strings as text', async () => {
    const pack = createStickerPack({
      identifier: 'demo',
      stickers: [{ image: '01.webp', emojis: ['📚'], accessibilityText: '<u>One</u>' }],
    })
    const wrapper = await mountPage(StickerPackThemedPage, {
      props: { pack, theme: { ...theme, stickersTitle: '<u>Title</u>' } },
    })
    expect(wrapper.find('u').exists()).toBe(false)
    expect(wrapper.text()).toContain('<u>Title</u>')
  })
})
