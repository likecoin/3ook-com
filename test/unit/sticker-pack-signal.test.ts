import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SIGNAL_PACK_URL, createStickerPack } from '../helpers/create-sticker-pack'
import StickerPackSignal from '~/components/StickerPackSignal.vue'

const { mockLogEvent } = vi.hoisted(() => ({ mockLogEvent: vi.fn() }))
mockNuxtImport('useLogEvent', () => mockLogEvent)

function mountSignal(packURL?: string) {
  const pack = createStickerPack({ identifier: 'demo' }, { signal: { packURL } })
  return mountSuspended(StickerPackSignal, { props: { pack } })
}

function $t(key: string) {
  return useNuxtApp().$i18n.t(key)
}

beforeEach(() => mockLogEvent.mockClear())

describe('StickerPackSignal', () => {
  it.each([
    undefined,
    '',
    'javascript:alert(1)',
    SIGNAL_PACK_URL.replace('signal.art', 'evil.com'),
    `${SIGNAL_PACK_URL}0`,
  ])('is a disabled button without a link for %j', async (packURL) => {
    const wrapper = await mountSignal(packURL)
    const button = wrapper.get('button')
    expect(button.text()).toBe($t('sticker_pack_cta_signal_coming_soon'))
    expect(button.attributes('disabled')).toBeDefined()
    expect(wrapper.find('a, [href], [target]').exists()).toBe(false)

    await button.trigger('click')
    expect(mockLogEvent).not.toHaveBeenCalled()
  })

  it('links out to Signal once the pack URL is set', async () => {
    const wrapper = await mountSignal(SIGNAL_PACK_URL)
    expect(wrapper.find('button').exists()).toBe(false)
    const link = wrapper.get('a')
    expect(link.text()).toBe($t('sticker_pack_cta_signal'))
    expect(link.attributes()).toMatchObject({
      href: SIGNAL_PACK_URL,
      target: '_blank',
      rel: 'noopener noreferrer',
    })

    await link.trigger('click')
    expect(mockLogEvent).toHaveBeenCalledExactlyOnceWith('sticker_pack_cta_click', {
      pack_id: 'demo',
      platform: 'web',
      action: 'add_signal',
    })
  })
})
