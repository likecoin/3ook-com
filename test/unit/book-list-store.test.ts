import { registerEndpoint } from '@nuxt/test-utils/runtime'
import { createError } from 'h3'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { useBookListStore } from '~/stores/book-list'

const NFT_CLASS_ID = '0xbook'
const PRICE_INDEX = 0

let deleteStatusCode = 200
registerEndpoint('/api/book-list', {
  method: 'DELETE',
  handler: () => {
    if (deleteStatusCode !== 200) {
      throw createError({ statusCode: deleteStatusCode })
    }
    return null
  },
})
registerEndpoint('/api/book-list', {
  method: 'POST',
  handler: () => ({ nftClassId: NFT_CLASS_ID, priceIndex: PRICE_INDEX }),
})

beforeEach(async () => {
  deleteStatusCode = 200
  setActivePinia(createPinia())
  await useBookListStore().addItem(NFT_CLASS_ID, PRICE_INDEX)
})

describe('removeItem', () => {
  it('removes the item once deleted', async () => {
    const store = useBookListStore()
    await store.removeItem(NFT_CLASS_ID, PRICE_INDEX)
    expect(store.count).toBe(0)
  })

  it('treats a 404 as already removed', async () => {
    deleteStatusCode = 404
    const store = useBookListStore()
    await expect(store.removeItem(NFT_CLASS_ID, PRICE_INDEX)).resolves.toBeUndefined()
    expect(store.count).toBe(0)
  })

  it('keeps the item and rethrows on other errors', async () => {
    deleteStatusCode = 500
    const store = useBookListStore()
    await expect(store.removeItem(NFT_CLASS_ID, PRICE_INDEX)).rejects.toMatchObject({ statusCode: 500 })
    expect(store.count).toBe(1)
  })
})
