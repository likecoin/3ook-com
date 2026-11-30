<template>
  <UCard>
    <UButton
      class="disabled:opacity-60"
      v-bind="buttonProps"
      icon="i-simple-icons-signal"
      color="neutral"
      variant="outline"
      size="xl"
      block
    />
  </UCard>
</template>

<script setup lang="ts">
import { isSignalPackURL } from '~~/shared/constants/sticker-packs'
import type { StickerPack } from '~~/shared/types/sticker-pack'

const props = defineProps<{ pack: StickerPack }>()

const { t: $t } = useI18n()
const { appPlatform } = useAppDetection()

const buttonProps = computed(() => {
  const packURL = props.pack.signal?.packURL
  if (!packURL || !isSignalPackURL(packURL)) {
    return { label: $t('sticker_pack_cta_signal_coming_soon'), disabled: true }
  }
  return {
    label: $t('sticker_pack_cta_signal'),
    to: packURL,
    target: '_blank' as const,
    rel: 'noopener noreferrer',
    onClick: handleClick,
  }
})

function handleClick() {
  useLogEvent('sticker_pack_cta_click', {
    pack_id: props.pack.manifest.identifier,
    platform: appPlatform.value,
    action: 'add_signal',
  })
}
</script>
