import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'

mockNuxtImport('useIsStoreCategoryEnabled', () => () => ref(true))

function createTag(id: string, isPublic: boolean) {
  return {
    id,
    name: { zh: `cms-${id}`, en: `cms-${id}` },
    description: { zh: '', en: '' },
    isPublic,
    isForStore: true,
    isForLibrary: true,
  } as BookstoreCMSTag
}

async function resolvePillLabels(path: string) {
  const tags = [createTag('latest', true), createTag('religion', false), createTag('travel', true), createTag('hidden', false)]
  let items: ReturnType<typeof useStoreTags>['allTagItems'] | undefined
  await mountSuspended(defineComponent({
    setup() {
      useQueryCache().setQueryData([BOOKSTORE_CMS_TAGS_QUERY_KEY], tags)
      items = useStoreTags({ routeName: ref('store'), isLibraryTab: ref(false) }).allTagItems
      return () => h('div')
    },
  }), { route: path })
  return items!.value.map(item => item.label)
}

describe('useStoreTags pills with categories on', () => {
  it('leaves out CMS tags that share a genre\'s slug, hidden or public', async () => {
    const labels = await resolvePillLabels('/store/religion')
    expect(labels).toContain('cms-latest')
    expect(labels).not.toContain('cms-religion')
    expect(labels).not.toContain('cms-travel')
  })

  it('still surfaces a hidden CMS tag on its own page', async () => {
    expect(await resolvePillLabels('/store/hidden')).toContain('cms-hidden')
  })
})
