// @vitest-environment node
import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { getStickerPackTheme } from '~~/shared/constants/sticker-pack-themes'
import { getStickerPack, stickerPacks } from '~~/shared/constants/sticker-packs'
import en from '~~/i18n/locales/en.json'
import zhHant from '~~/i18n/locales/zh-Hant.json'

const theme = getStickerPackTheme('q-agent')!

describe('sticker pack themes', () => {
  it('only covers q-agent', () => {
    expect(stickerPacks.filter(p => getStickerPackTheme(p.manifest.identifier)).map(p => p.manifest.identifier)).toEqual(['q-agent'])
    expect(getStickerPackTheme('constructor')).toBeUndefined()
  })

  it('leaves Library the second after its pack window', () => {
    const packEnd = new Date(getStickerPack('q-agent')!.endsAt!).getTime()
    expect(new Date(theme.libraryEndsAt).getTime()).toBe(packEnd + 1000)
    expect(theme.libraryEndsAt).toBe('2027-01-01T00:00:00+08:00')
  })

  it('lists each book once with its cover', () => {
    const books = theme.bookGroups.flatMap(group => group.books)
    expect(books).toHaveLength(36)
    expect(new Set(books.map(book => book.classId)).size).toBe(36)
    for (const { classId, volume, title } of books) {
      expect(classId).toMatch(/^0x[\da-f]{40}$/)
      expect(title).not.toContain('Q版特工')
      expect(existsSync(`public${theme.assetPath}/covers/v${volume}.webp`), volume).toBe(true)
    }
    expect(books[0]).toEqual({
      classId: '0xe40ac4d7cb2f71c4efe4322681be19cffe21249c',
      volume: '1-3',
      title: '極度任務、挪亞方舟、百慕達三角',
    })
    expect(books.at(-1)).toMatchObject({ volume: '44', title: 'A.I.' })
  })

  it('has its art files', () => {
    for (const { src } of [theme.hero.image, theme.hero.logo, theme.intro.agent.image]) {
      expect(existsSync(`public${theme.assetPath}/${src}`), src).toBe(true)
    }
  })

  it.each([['en', en], ['zh-Hant', zhHant]] as const)('has %s labels', (_, messages) => {
    const keys = Object.keys(messages).filter(key => key.startsWith('sticker_pack_theme_'))
    expect(keys).toEqual([
      'sticker_pack_theme_cta_member',
      'sticker_pack_theme_cta_read',
      'sticker_pack_theme_deadline',
      'sticker_pack_theme_start_reading',
      'sticker_pack_theme_sticker_count',
      'sticker_pack_theme_tab_books',
      'sticker_pack_theme_tab_intro',
      'sticker_pack_theme_tab_stickers',
    ])
  })
})
