import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'

import storeCategoryMiddleware from '~/middleware/store-category.global'

const { mockNavigateTo, flag } = vi.hoisted(() => ({
  mockNavigateTo: vi.fn(),
  flag: { value: true },
}))

mockNuxtImport('navigateTo', () => mockNavigateTo)
mockNuxtImport('useIsStoreCategoryEnabled', () => () => flag)

function run(path: string) {
  const route = useRouter().resolve(path) as Parameters<typeof storeCategoryMiddleware>[0]
  return storeCategoryMiddleware(route, route)
}

describe('store-category redirects', () => {
  beforeEach(() => {
    mockNavigateTo.mockClear()
    flag.value = true
  })

  it.each([
    ['/store/popular-literature?utm_source=qa', '/store/fiction?utm_source=qa'],
    ['/library/society', '/library/society-politics'],
    ['/store?genre=History', '/store/history'],
  ])('sends %s to %s without a cacheable redirect', (from, to) => {
    run(from)
    expect(mockNavigateTo).toHaveBeenCalledTimes(1)
    const [target, options] = mockNavigateTo.mock.calls[0]!
    expect(useRouter().resolve(target).fullPath).toBe(to)
    expect(options).toEqual({ redirectCode: 302 })
  })

  it.each(['/store/christianity', '/store/fiction', '/store?genre=Fiction&q=a'])('leaves %s alone', (path) => {
    run(path)
    expect(mockNavigateTo).not.toHaveBeenCalled()
  })

  it('does nothing with the flag off', () => {
    flag.value = false
    run('/store/popular-literature')
    expect(mockNavigateTo).not.toHaveBeenCalled()
  })
})
