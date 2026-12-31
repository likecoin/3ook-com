import { describe, expect, it } from 'vitest'
import { getResumeReadingItems } from '~/utils/bookshelf-item'

function createItem(nftClassId: string, overrides = {}) {
  return { nftClassId, lastOpenedTime: 1, progress: 0.5, ...overrides }
}

function getIds(items: ReturnType<typeof createItem>[], limit = 3) {
  return getResumeReadingItems(items, limit).map(item => item.nftClassId)
}

describe('getResumeReadingItems', () => {
  it('lists the most recently opened books first, up to the limit', () => {
    expect(getIds([
      createItem('a', { lastOpenedTime: 1 }),
      createItem('b', { lastOpenedTime: 3 }),
      createItem('c', { lastOpenedTime: 2 }),
    ], 2)).toEqual(['b', 'c'])
  })

  it('keeps a just-opened book still at 0%', () => {
    expect(getIds([createItem('a', { progress: 0 })])).toEqual(['a'])
  })

  it('skips books never opened', () => {
    expect(getIds([createItem('a', { lastOpenedTime: 0 })])).toEqual([])
  })

  it('skips books read to the end, even if not marked finished', () => {
    expect(getIds([
      createItem('a', { progress: 1 }),
      createItem('b', { progress: 0.996 }),
      createItem('c', { progress: 0.99 }),
    ])).toEqual(['c'])
  })

  it('skips finished, given-up and archived books', () => {
    expect(getIds([
      createItem('a', { completedAt: 1 }),
      createItem('b', { didNotFinishAt: 1 }),
      createItem('c', { archivedAt: 1 }),
      createItem('d', { completedAt: null, didNotFinishAt: null, archivedAt: null }),
    ])).toEqual(['d'])
  })
})
