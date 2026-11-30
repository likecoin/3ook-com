export interface StickerPackThemeImage {
  src: string
  width: number
  height: number
}

export interface StickerPackThemeBook {
  classId: string
  volume: string
  title: string
}

export interface StickerPackTheme {
  packId: string
  /** Static directory of the art and covers. */
  assetPath: string
  /** Language of the book content below. */
  lang: string
  /** When the books leave the library, ISO 8601 with timezone offset. */
  libraryEndsAt: string
  colors: Record<'ink' | 'ink-soft' | 'ink-deep' | 'ink-muted' | 'accent' | 'accent-soft' | 'accent-ink', string>
  hero: {
    image: StickerPackThemeImage
    logo: StickerPackThemeImage
    byline: string
    title: string
    offer: { accent: string, text: string }
    description: string[]
  }
  stickersTitle: string
  intro: {
    agent: {
      image: StickerPackThemeImage
      name: string
      description: string
      tags: string[]
    }
    quote: { text: string, source: string }
    stats: { value: string, label: string }[]
    sections: { title: string, text: string }[]
    ending: { lines: string[], classId: string }
  }
  booksTitle: string
  bookGroups: { title: string, note: string, isOmnibus?: boolean, books: StickerPackThemeBook[] }[]
}
