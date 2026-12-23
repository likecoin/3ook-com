import { mockNuxtImport, registerEndpoint } from '@nuxt/test-utils/runtime'
import { createError } from 'h3'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useBookListStore } from '~/stores/book-list'

const { mockApiFetch } = vi.hoisted(() => ({ mockApiFetch: vi.fn() }))
mockNuxtImport('apiFetch', () => mockApiFetch)

const NFT_CLASS_ID = '0xbook'
const PRICE_INDEX = 0

let deleteStatusCode = 200
let deleteCount = 0
registerEndpoint('/api/book-list', {
  method: 'DELETE',
  handler: () => {
    deleteCount += 1
    if (deleteStatusCode !== 200) {
      throw createError({ statusCode: deleteStatusCode })
    }
    return null
  },
})
let postGate: Promise<unknown> = Promise.resolve()
registerEndpoint('/api/book-list', {
  method: 'POST',
  handler: async () => {
    await postGate
    return { nftClassId: NFT_CLASS_ID, priceIndex: PRICE_INDEX }
  },
})

let getGate: Promise<unknown> = Promise.resolve()
// Taken in order by the reads as they arrive; a read without one waits on getGate and finds the item.
let getPlans: { gate: Promise<unknown>, statusCode: number }[] = []
registerEndpoint('/api/book-list', {
  method: 'GET',
  handler: async () => {
    const { gate, statusCode } = getPlans.shift() ?? { gate: getGate, statusCode: 200 }
    await gate
    if (statusCode !== 200) throw createError({ statusCode })
    return { nftClassId: NFT_CLASS_ID, priceIndex: PRICE_INDEX }
  },
})

function createGate<T>() {
  let open!: (value: T) => void
  const promise = new Promise<T>((resolve) => {
    open = resolve
  })
  return { promise, open }
}

beforeEach(async () => {
  mockApiFetch.mockReset()
  getGate = Promise.resolve()
  getPlans = []
  postGate = Promise.resolve()
  deleteStatusCode = 200
  deleteCount = 0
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

  it('sends one request for repeated removals of the same item', async () => {
    const store = useBookListStore()
    await Promise.all([
      store.removeItem(NFT_CLASS_ID, PRICE_INDEX),
      store.removeItem(NFT_CLASS_ID, PRICE_INDEX),
    ])
    expect(deleteCount).toBe(1)
    expect(store.count).toBe(0)
  })
})

describe('checkItemExists', () => {
  it('does not bring back an item removed while its read was in flight', async () => {
    const store = useBookListStore()
    // On the server but not cached, so the check has to ask.
    store.clearItems()
    let openGate!: () => void
    getGate = new Promise<void>((resolve) => {
      openGate = resolve
    })

    const check = store.checkItemExists(NFT_CLASS_ID, PRICE_INDEX)
    await store.removeItem(NFT_CLASS_ID, PRICE_INDEX)
    // The read was answered before the removal, so it still finds the item.
    openGate()

    expect(await check).toBe(false)
    expect(store.count).toBe(0)
  })

  it('does not refill a list cleared while a read was in flight', async () => {
    const store = useBookListStore()
    store.clearItems()
    let openGate!: () => void
    getGate = new Promise<void>((resolve) => {
      openGate = resolve
    })

    const check = store.checkItemExists(NFT_CLASS_ID, PRICE_INDEX)
    store.clearItems()
    openGate()
    await check

    expect(store.count).toBe(0)
  })
})

describe('account change', () => {
  it('drops the cache and the reads the previous account has in flight', async () => {
    const { session } = useUserSession()
    session.value = { user: { evmWallet: '0xA' } } as typeof session.value
    const store = useBookListStore()
    const lookup = createGate<undefined>()
    getGate = lookup.promise

    const check = store.checkItemExists(NFT_CLASS_ID, PRICE_INDEX)
    session.value = { user: { evmWallet: '0xB' } } as typeof session.value
    lookup.open(undefined)

    expect(await check).toBe(false)
    expect(store.count).toBe(0)
  })

  it('keeps an add that outlives its account out of the next account\'s cache', async () => {
    const { session } = useUserSession()
    session.value = { user: { evmWallet: '0xA' } } as typeof session.value
    const store = useBookListStore()
    const post = createGate<undefined>()
    postGate = post.promise

    const add = store.addItem(NFT_CLASS_ID, PRICE_INDEX)
    session.value = { user: { evmWallet: '0xB' } } as typeof session.value
    post.open(undefined)
    await add

    expect(store.count).toBe(0)
  })

  it('removes an item a newer check no longer finds', async () => {
    const store = useBookListStore()
    store.clearItems()
    const olderLookup = createGate<undefined>()
    const newerLookup = createGate<undefined>()
    getPlans = [
      { gate: olderLookup.promise, statusCode: 200 },
      { gate: newerLookup.promise, statusCode: 404 },
    ]
    const olderCheck = store.checkItemExists(NFT_CLASS_ID, PRICE_INDEX)
    const newerCheck = store.checkItemExists(NFT_CLASS_ID, PRICE_INDEX)
    // The older read lands first and caches the item.
    olderLookup.open(undefined)
    await olderCheck
    newerLookup.open(undefined)

    expect(await newerCheck).toBe(false)
    expect(store.count).toBe(0)
  })
})

describe('loadItems', () => {
  it('lets a lookup asked later stand when an older empty list lands first', async () => {
    const store = useBookListStore()
    store.clearItems()
    const list = createGate<{ items: never[] }>()
    mockApiFetch.mockReturnValueOnce(list.promise)
    const lookup = createGate<undefined>()
    getGate = lookup.promise

    const load = store.loadItems()
    const check = store.checkItemExists(NFT_CLASS_ID, PRICE_INDEX)
    list.open({ items: [] })
    await load
    lookup.open(undefined)

    expect(await check).toBe(true)
    expect(store.count).toBe(1)
  })

  it('keeps an item looked up after an older list was asked', async () => {
    const store = useBookListStore()
    store.clearItems()
    const list = createGate<{ items: never[] }>()
    mockApiFetch.mockReturnValueOnce(list.promise)

    const load = store.loadItems()
    await store.checkItemExists(NFT_CLASS_ID, PRICE_INDEX)
    list.open({ items: [] })
    await load

    expect(store.count).toBe(1)
  })

  it('ignores an older list that lands after a newer one', async () => {
    const store = useBookListStore()
    store.clearItems()
    const olderList = createGate<{ items: never[] }>()
    const item = { nftClassId: NFT_CLASS_ID, priceIndex: PRICE_INDEX }
    mockApiFetch.mockReturnValueOnce(olderList.promise).mockResolvedValueOnce({ items: [item] })

    const olderLoad = store.loadItems()
    await store.loadItems()
    olderList.open({ items: [] })
    await olderLoad

    expect(store.count).toBe(1)
  })
})
