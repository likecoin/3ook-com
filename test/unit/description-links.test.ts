import { describe, expect, it } from 'vitest'
import { parseDescriptionLinks, stripDescriptionLinks } from '~/utils/description-links'

describe('parseDescriptionLinks', () => {
  it('keeps link-free text, line breaks and other markdown as one segment', () => {
    const text = '**書**印出來以後，\n\n- 書本身就有<b>自己</b>的生命。'
    expect(parseDescriptionLinks(text)).toEqual([{ text }])
    expect(parseDescriptionLinks('')).toEqual([])
  })

  it('links bare and labelled URLs', () => {
    expect(parseDescriptionLinks('官網 https://a.com/x?y=1#z\n[臉書](https://fb.com/a) 見')).toEqual([
      { text: '官網 ' },
      { text: 'https://a.com/x?y=1#z', href: 'https://a.com/x?y=1#z' },
      { text: '\n' },
      { text: '臉書', href: 'https://fb.com/a' },
      { text: ' 見' },
    ])
  })

  it.each([
    ['官網：https://a.com，歡迎', 'https://a.com'],
    ['官網：https://a.com歡迎', 'https://a.com'],
    ['（https://a.com/書籍）', 'https://a.com/書籍'],
    ['「https://a.com/x」。', 'https://a.com/x'],
    ['Visit https://a.com/x.', 'https://a.com/x'],
    ['(see https://a.com/x)', 'https://a.com/x'],
    ['https://a.com/x_(y)', 'https://a.com/x_(y)'],
    ['[wiki](https://a.com/x_(y))', 'https://a.com/x_(y)'],
    ['https://a.com:8080/?', 'https://a.com:8080/'],
    ['[聯絡](https://a.com/?text=Hello!)', 'https://a.com/?text=Hello!'],
  ])('finds where the URL ends in %s', (text, href) => {
    const segments = parseDescriptionLinks(text)
    expect(segments.map(segment => segment.href).filter(Boolean)).toEqual([href])
  })

  it.each([
    'javascript:alert(1)',
    '[x](javascript:alert(1))',
    '[x](data:text/html,hi)',
    '[x](/store)',
    '[x](//a.com)',
    '<a href="javascript:alert(1)">x</a>',
  ])('leaves %s as text', (text) => {
    expect(parseDescriptionLinks(text)).toEqual([{ text }])
  })
})

describe('stripDescriptionLinks', () => {
  it.each([
    ['官網：https://a.com，歡迎', '官網：，歡迎'],
    ['[臉書](https://fb.com/a) 見', '臉書 見'],
    ['[wiki](https://a.com/x_(y))', 'wiki'],
    ['第一行\nhttps://a.com', '第一行'],
    ['[https://a.com](https://a.com)', ''],
    ['[官網 https://a.com](https://a.com)', '官網'],
    ['沒有連結', '沒有連結'],
  ])('strips %s', (text, expected) => {
    expect(stripDescriptionLinks(text)).toBe(expected)
  })
})
