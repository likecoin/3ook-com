import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it } from 'vitest'
import { ref } from 'vue'
import enRaw from '~~/i18n/locales/en.json?raw'
import zhHantRaw from '~~/i18n/locales/zh-Hant.json?raw'
import { useBookListCopy } from '~/composables/use-book-list-copy'
import type { BookListCopy } from '~/composables/use-book-list-copy'

const { mockState } = vi.hoisted(() => ({
  mockState: { isApp: { value: false } },
}))

// ?raw: the i18n plugin compiles plain JSON imports into message ASTs.
const en: Record<string, string> = JSON.parse(enRaw)
const zhHant: Record<string, string> = JSON.parse(zhHantRaw)

mockNuxtImport('useAppDetection', () => () => ({ isApp: mockState.isApp }))
mockNuxtImport('useI18n', () => () => ({ t: (key: string) => en[key] }))

const APP_KEYS = [
  'book_list_app_description',
  'book_list_app_empty_description',
  'book_list_app_item_added_toast_description',
  'book_list_app_item_removed_toast_description',
  'book_list_app_loading_description',
  'book_list_app_please_login',
  'book_list_app_title',
  'error_book_list_app_add',
  'error_book_list_app_load',
  'error_book_list_app_remove',
  'product_page_app_add_to_book_list_button_label',
  'product_page_app_remove_from_book_list_button_label',
]
// The list page, its items and the added toast show these to app readers
// as they are, outside useBookListCopy.
const SHARED_KEYS = [
  'book_list_added_toast_view_button_label',
  'book_list_empty_cta_button_label',
  'book_list_header_item_label',
  'book_list_item_remove_tooltip_text',
]
const LOCALES: Record<string, Record<string, string>> = { 'en': en, 'zh-Hant': zhHant }
const CART_WORDING = /cart|checkout|購物車|結帳/i

const ICON_FIELDS = ['listIcon', 'addIcon', 'savedIcon', 'removedIcon'] as const

beforeEach(() => {
  mockState.isApp = ref(false)
})

describe('useBookListCopy', () => {
  it('returns cart copy and cart icons on the web', () => {
    const copy = useBookListCopy().value
    expect(copy.title).toBe('Cart')
    expect(copy.addLabel).toBe('Add to cart')
    expect(copy.addIcon).toBe('i-material-symbols-add-shopping-cart-rounded')
    expect(copy.savedIcon).toBe('i-material-symbols-shopping-cart-rounded')
    expect(copy.removedIcon).toBe('i-material-symbols-remove-shopping-cart-rounded')
    expect(copy.listIcon).toBe('i-material-symbols-shopping-cart-outline-rounded')
  })

  it('returns reading-list copy and heart icons in the app', () => {
    mockState.isApp.value = true
    const copy = useBookListCopy().value
    expect(copy.title).toBe('Reading list')
    expect(copy.addedToast).toBe('Saved to your list')
    expect(copy.addLabel).toBe('Save to list')
    expect(copy.listIcon).toBe('i-material-symbols-favorite-outline-rounded')
    expect(copy.addIcon).toBe('i-material-symbols-favorite-outline-rounded')
    expect(copy.savedIcon).toBe('i-material-symbols-favorite-rounded')
    expect(copy.removedIcon).toBe('i-material-symbols-heart-minus-rounded')
  })

  it('follows isApp reactively', () => {
    const copy = useBookListCopy()
    expect(copy.value.title).toBe('Cart')
    mockState.isApp.value = true
    expect(copy.value.title).toBe('Reading list')
  })

  it.each(['en', 'zh-Hant'])('has no cart or checkout wording in any app copy (%s)', (locale) => {
    const messages = LOCALES[locale]!
    const textValues = APP_KEYS.map(key => messages[key])
    expect(textValues).toHaveLength(12)
    for (const value of textValues) {
      expect(value).toBeTypeOf('string')
      expect(value).not.toMatch(CART_WORDING)
    }
  })

  it.each(['en', 'zh-Hant'])('has no cart or checkout wording in the shared keys the app shows (%s)', (locale) => {
    const messages = LOCALES[locale]!
    for (const key of SHARED_KEYS) {
      expect(messages[key], key).toBeTypeOf('string')
      expect(messages[key], key).not.toMatch(CART_WORDING)
    }
  })

  it('has no cart wording in any app text field, and no cart icon', () => {
    mockState.isApp.value = true
    const copy = useBookListCopy().value
    for (const [field, value] of Object.entries(copy) as [keyof BookListCopy, string][]) {
      expect(value, field).toBeTruthy()
      if (ICON_FIELDS.includes(field as typeof ICON_FIELDS[number])) {
        expect(value, field).toMatch(/^i-material-symbols-/)
        expect(value, field).not.toMatch(/shopping-cart/)
      }
      else {
        expect(value, field).not.toMatch(CART_WORDING)
      }
    }
  })

  it('has every *_app_* key in both locale files', () => {
    for (const messages of Object.values(LOCALES)) {
      const appKeys = Object.keys(messages).filter(key => /(^|_)app_/.test(key) && /book_list/.test(key))
      expect(appKeys.sort()).toEqual([...APP_KEYS].sort())
    }
  })
})
